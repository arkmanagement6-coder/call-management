const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { authenticateJWT } = require('../middleware/auth');

// @route   GET api/analytics/dashboard
// @desc    Retrieve dynamic dashboard aggregates & charts
router.get('/dashboard', authenticateJWT, (req, res) => {
  const { role, userId } = req.user;
  
  // Base entities
  let allLeads = db.getCollection('leads');
  let allCalls = db.getCollection('calls');
  let allUsers = db.getCollection('users');

  // Filter based on role if necessary
  if (role === 'team-leader') {
    const team = db.findOne('teams', t => t.leaderId === userId);
    if (team) {
      allLeads = allLeads.filter(l => l.assignedTo === null || team.memberIds.includes(l.assignedTo));
      allCalls = allCalls.filter(c => team.memberIds.includes(c.agentId));
      allUsers = allUsers.filter(u => u.id === userId || team.memberIds.includes(u.id));
    } else {
      allLeads = [];
      allCalls = [];
      allUsers = [db.findOne('users', u => u.id === userId)];
    }
  } else if (role === 'candidate') {
    allLeads = allLeads.filter(l => l.assignedTo === userId);
    allCalls = allCalls.filter(c => c.agentId === userId);
    allUsers = allUsers.filter(u => u.id === userId);
  }

  // KPIs Calculations
  const totalCalls = allCalls.length;
  const totalLeads = allLeads.length;
  
  // Total talk time
  const totalTalkTime = allCalls.reduce((sum, c) => sum + c.duration, 0);
  const avgDuration = totalCalls > 0 ? Math.round(totalTalkTime / totalCalls) : 0;
  
  // Conversions & Status rates
  const statusCounts = {
    'Pending': 0,
    'Interested': 0,
    'Callback': 0,
    'Converted': 0,
    'Not Interested': 0,
    'Busy': 0,
    'Wrong Number': 0
  };
  
  allLeads.forEach(l => {
    if (statusCounts[l.status] !== undefined) {
      statusCounts[l.status]++;
    }
  });

  const convertedCount = statusCounts['Converted'] || 0;
  const conversionRate = totalLeads > 0 ? ((convertedCount / totalLeads) * 100).toFixed(1) : '0.0';

  // Lead Conversion Funnel
  const funnelData = [
    { name: 'Total Leads', value: totalLeads },
    { name: 'Contacted', value: allLeads.filter(l => l.status !== 'Pending').length },
    { name: 'Callbacks/Interested', value: allLeads.filter(l => l.status === 'Interested' || l.status === 'Callback').length },
    { name: 'Converted', value: convertedCount }
  ];

  // Call volume over last 7 days
  const callVolumeDays = {};
  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const dayStr = date.toLocaleDateString('en-US', { weekday: 'short' });
    callVolumeDays[dayStr] = 0;
  }

  allCalls.forEach(c => {
    const dayStr = new Date(c.timestamp).toLocaleDateString('en-US', { weekday: 'short' });
    if (callVolumeDays[dayStr] !== undefined) {
      callVolumeDays[dayStr]++;
    }
  });

  const callHistoryChart = Object.keys(callVolumeDays).map(day => ({
    name: day,
    calls: callVolumeDays[day]
  }));

  // Leaderboard (Agent performance aggregates)
  const agentPerformance = {};
  const candidates = db.find('users', u => u.role === 'candidate');
  
  candidates.forEach(c => {
    agentPerformance[c.id] = {
      id: c.id,
      name: c.name,
      calls: 0,
      talkTime: 0,
      converted: 0,
      interested: 0,
      targetCalls: c.targetCalls || 40
    };
  });

  allCalls.forEach(c => {
    if (agentPerformance[c.agentId]) {
      agentPerformance[c.agentId].calls++;
      agentPerformance[c.agentId].talkTime += c.duration;
      if (c.status === 'Converted') agentPerformance[c.agentId].converted++;
      if (c.status === 'Interested') agentPerformance[c.agentId].interested++;
    }
  });

  const leaderboard = Object.values(agentPerformance).sort((a, b) => b.converted - a.converted || b.calls - a.calls);

  // Notifications for the current user
  const userNotifications = db.find('notifications', n => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10);

  res.json({
    success: true,
    stats: {
      totalCalls,
      totalLeads,
      avgDuration,
      conversionRate,
      statusCounts,
      funnelData,
      callHistoryChart,
      leaderboard,
      userNotifications
    }
  });
});

module.exports = router;
