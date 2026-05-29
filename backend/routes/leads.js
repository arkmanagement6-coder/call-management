const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticateJWT, restrictToRoles } = require('../middleware/auth');

// @route   GET api/leads
// @desc    Retrieve leads based on role credentials
router.get('/', authenticateJWT, (req, res) => {
  const { role, userId } = req.user;
  let leads = [];

  if (role === 'super-admin' || role === 'admin') {
    leads = db.getCollection('leads');
  } else if (role === 'team-leader') {
    // Find the TL's team
    const team = db.findOne('teams', t => t.leaderId === userId);
    if (team) {
      leads = db.find('leads', l => l.assignedTo === null || team.memberIds.includes(l.assignedTo));
    } else {
      leads = db.find('leads', l => l.assignedTo === null);
    }
  } else if (role === 'candidate') {
    leads = db.find('leads', l => l.assignedTo === userId);
  }

  // Hydrate assigned user names
  const allUsers = db.getCollection('users');
  const userMap = allUsers.reduce((map, u) => {
    map[u.id] = u.name;
    return map;
  }, {});

  const hydratedLeads = leads.map(l => ({
    ...l,
    assignedName: l.assignedTo ? (userMap[l.assignedTo] || 'Unknown Agent') : 'Unassigned'
  }));

  res.json({ success: true, leads: hydratedLeads });
});

// @route   POST api/leads
// @desc    Add a single lead manually
router.post('/', authenticateJWT, restrictToRoles('super-admin', 'admin', 'team-leader'), (req, res) => {
  const { name, phone, email, city, source, assignedTo } = req.body;

  if (!name || !phone) {
    return res.status(400).json({ success: false, message: 'Name and phone number are required.' });
  }

  const newLead = {
    name,
    phone,
    email: email || '',
    city: city || 'Unknown',
    source: source || 'Manual Entry',
    status: 'Pending',
    assignedTo: assignedTo || null
  };

  const createdLead = db.insert('leads', newLead);
  res.status(201).json({ success: true, lead: createdLead });
});

// @route   POST api/leads/bulk-upload
// @desc    Simulate Excel/CSV Bulk Lead Import
router.post('/bulk-upload', authenticateJWT, restrictToRoles('super-admin', 'admin', 'team-leader'), (req, res) => {
  const { leads } = req.body; // Array of lead objects

  if (!leads || !Array.isArray(leads) || leads.length === 0) {
    return res.status(400).json({ success: false, message: 'No valid lead array found.' });
  }

  const addedLeads = [];
  leads.forEach(l => {
    if (l.name && l.phone) {
      const newLead = {
        name: l.name,
        phone: l.phone,
        email: l.email || '',
        city: l.city || 'Unknown',
        source: l.source || 'Bulk CSV Import',
        status: 'Pending',
        assignedTo: null
      };
      const saved = db.insert('leads', newLead);
      addedLeads.push(saved);
    }
  });

  res.status(201).json({
    success: true,
    message: `Successfully imported ${addedLeads.length} leads in bulk.`,
    count: addedLeads.length
  });
});

// @route   POST api/leads/assign
// @desc    Distribute leads to candidates (Auto round-robin or Manual assignment)
router.post('/assign', authenticateJWT, restrictToRoles('super-admin', 'admin', 'team-leader'), (req, res) => {
  const { type, leadIds, agentIds, agentId } = req.body;

  if (type === 'manual') {
    if (!leadIds || !Array.isArray(leadIds) || !agentId) {
      return res.status(400).json({ success: false, message: 'Lead IDs and target Agent ID are required.' });
    }

    // Manual update
    db.update('leads', l => leadIds.includes(l.id), { assignedTo: agentId });
    
    // Send notifications to the target agent
    leadIds.forEach(id => {
      const lead = db.findOne('leads', l => l.id === id);
      if (lead) {
        db.insert('notifications', {
          userId: agentId,
          title: 'New Lead Assigned',
          message: `Lead ${lead.name} has been assigned to you for telecalling.`,
          read: false
        });
      }
    });

    return res.json({ success: true, message: `Assigned ${leadIds.length} leads to agent.` });

  } else if (type === 'auto') {
    // Auto round-robin distribution
    const unassignedLeads = db.find('leads', l => l.assignedTo === null);
    
    let targetAgents = agentIds;
    if (!targetAgents || targetAgents.length === 0) {
      // Fetch all candidates by default
      const candidates = db.find('users', u => u.role === 'candidate');
      targetAgents = candidates.map(c => c.id);
    }

    if (unassignedLeads.length === 0) {
      return res.status(400).json({ success: false, message: 'No unassigned leads found for distribution.' });
    }

    if (targetAgents.length === 0) {
      return res.status(400).json({ success: false, message: 'No active candidates available for assignment.' });
    }

    let assignedCount = 0;
    unassignedLeads.forEach((lead, index) => {
      const agentId = targetAgents[index % targetAgents.length];
      lead.assignedTo = agentId;
      assignedCount++;

      // Notify the telecaller
      db.insert('notifications', {
        userId: agentId,
        title: 'Auto Assigned Lead',
        message: `Lead ${lead.name} has been auto-assigned via system round-robin.`,
        read: false
      });
    });

    db.save();
    return res.json({
      success: true,
      message: `Distributed ${assignedCount} leads among ${targetAgents.length} agents via round-robin.`,
      assignedCount
    });
  }

  res.status(400).json({ success: false, message: 'Invalid assignment type specified.' });
});

// @route   PUT api/leads/:id
// @desc    Update single lead details (Status, Notes, etc.)
router.put('/:id', authenticateJWT, (req, res) => {
  const { id } = req.params;
  const updateFields = req.body;

  const lead = db.findOne('leads', l => l.id === id);
  if (!lead) {
    return res.status(404).json({ success: false, message: 'Lead not found.' });
  }

  // Restrict telecaller updates to their assigned leads only
  if (req.user.role === 'candidate' && lead.assignedTo !== req.user.userId) {
    return res.status(403).json({ success: false, message: 'Unauthorized. This lead is assigned to another agent.' });
  }

  db.update('leads', l => l.id === id, updateFields);
  
  res.json({ success: true, message: 'Lead details updated successfully.' });
});

module.exports = router;
