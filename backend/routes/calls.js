const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticateJWT, restrictToRoles } = require('../middleware/auth');

// In-memory active calls tracker (for live monitoring dashboard)
let activeCalls = [];

// Simple local AI engine to mock Sentiment & Summaries
const performSentimentAnalysis = (notes = '') => {
  const text = notes.toLowerCase();
  const positiveWords = ['interested', 'buy', 'converted', 'good', 'happy', 'yes', 'agreed', 'demo', 'callback', 'schedule'];
  const negativeWords = ['not', 'dnd', 'busy', 'wrong', 'disconnected', 'angry', 'no', 'rejected', 'remove'];
  
  let score = 0;
  positiveWords.forEach(w => { if (text.includes(w)) score++; });
  negativeWords.forEach(w => { if (text.includes(w)) score--; });

  if (score > 0) return 'Positive';
  if (score < 0) return 'Negative';
  return 'Neutral';
};

const generateAISummary = (leadName, notes = '', status = '') => {
  if (!notes) return `Agent attempted to call ${leadName}. Call outcome was: ${status}.`;
  
  // Custom smart summarization
  return `Agent connected with ${leadName}. Key discussion point: "${notes}". The customer status was logged as ${status}. Recommendation: Follow up accordingly.`;
};

// @route   POST api/calls/start
// @desc    Initiate a simulated call (Add to live active calls list)
router.post('/start', authenticateJWT, (req, res) => {
  const { leadId } = req.body;
  const { userId, name } = req.user;

  if (!leadId) {
    return res.status(400).json({ success: false, message: 'Lead ID is required to initiate call.' });
  }

  const lead = db.findOne('leads', l => l.id === leadId);
  if (!lead) {
    return res.status(404).json({ success: false, message: 'Lead not found.' });
  }

  const callSessionId = 'live-' + Math.random().toString(36).substr(2, 9);
  
  const activeCall = {
    id: callSessionId,
    leadId,
    leadName: lead.name,
    phone: lead.phone,
    agentId: userId,
    agentName: name,
    startTime: new Date().toISOString(),
    status: 'Ringing'
  };

  activeCalls.push(activeCall);
  
  res.json({ success: true, callId: callSessionId, message: 'Call initiated successfully.' });
});

// @route   POST api/calls/active/update
// @desc    Update active call state (Ringing -> Connected -> Disconnected)
router.post('/active/update', authenticateJWT, (req, res) => {
  const { callId, status } = req.body;
  
  activeCalls = activeCalls.map(c => {
    if (c.id === callId) {
      return { ...c, status };
    }
    return c;
  });

  res.json({ success: true });
});

// @route   POST api/calls/complete
// @desc    Save call results, record feedback, generate mock recording & AI summary
router.post('/complete', authenticateJWT, (req, res) => {
  const { callId, leadId, duration, status, notes, followUpDate } = req.body;
  const { userId, name } = req.user;

  if (!leadId || duration === undefined) {
    return res.status(400).json({ success: false, message: 'Lead ID and duration are required.' });
  }

  const lead = db.findOne('leads', l => l.id === leadId);
  if (!lead) {
    return res.status(404).json({ success: false, message: 'Lead not found.' });
  }

  // Remove call from active list
  activeCalls = activeCalls.filter(c => c.id !== callId);

  // Analyze notes & status for AI Mock outcomes
  const sentiment = performSentimentAnalysis(notes);
  const aiSummary = generateAISummary(lead.name, notes, status);
  const recordingIndex = Math.floor(Math.random() * 5) + 1; // 1 to 5 mock audios

  const newCallLog = {
    leadId,
    agentId: userId,
    agentName: name,
    leadName: lead.name,
    duration: parseInt(duration),
    status,
    sentiment,
    summary: aiSummary,
    notes: notes || 'No call notes submitted.',
    recordingUrl: `/audio/simulated_rec_${recordingIndex}.mp3`,
    timestamp: new Date().toISOString()
  };

  const savedCall = db.insert('calls', newCallLog);

  // Update lead status and follow-up data
  const leadUpdate = { status };
  if (status === 'Callback' && followUpDate) {
    leadUpdate.followUpDate = followUpDate;
  }
  db.update('leads', l => l.id === leadId, leadUpdate);

  // Generate notification for callback if scheduled
  if (status === 'Callback' && followUpDate) {
    db.insert('notifications', {
      userId,
      title: 'Callback Scheduled',
      message: `Follow up scheduled with ${lead.name} on ${new Date(followUpDate).toLocaleDateString()}`,
      read: false
    });
  }

  res.json({
    success: true,
    call: savedCall,
    message: 'Call logged, AI analytics updated successfully.'
  });
});

// @route   GET api/calls
// @desc    Get historic call logs based on role authentication
router.get('/', authenticateJWT, (req, res) => {
  const { role, userId } = req.user;
  let calls = [];

  if (role === 'super-admin' || role === 'admin') {
    calls = db.getCollection('calls');
  } else if (role === 'team-leader') {
    const team = db.findOne('teams', t => t.leaderId === userId);
    if (team) {
      calls = db.find('calls', c => team.memberIds.includes(c.agentId));
    } else {
      calls = [];
    }
  } else if (role === 'candidate') {
    calls = db.find('calls', c => c.agentId === userId);
  }

  // Sort calls by timestamp descending
  const sortedCalls = calls.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  res.json({ success: true, calls: sortedCalls });
});

// @route   GET api/calls/live
// @desc    Get live active calls list (Admin view)
router.get('/live', authenticateJWT, restrictToRoles('super-admin', 'admin', 'team-leader'), (req, res) => {
  res.json({ success: true, activeCalls });
});

module.exports = router;
