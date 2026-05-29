const { useState, useEffect, useRef, useMemo } = React;

// ==========================================
// 1. WEBAUDIO TELEPHONY SYNTHESIZER
// ==========================================
class TelephonySynthesizer {
  constructor() {
    this.ctx = null;
    this.ringInterval = null;
    this.oscillators = [];
    this.gainNodes = [];
  }

  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  playRinging() {
    this.init();
    this.stop();

    let ringState = true;
    const triggerRing = () => {
      if (ringState) {
        // Standard US/India ringback tone: 440Hz + 480Hz mixed
        const osc1 = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc1.frequency.value = 440;
        osc2.frequency.value = 480;
        gain.gain.setValueAtTime(0.0, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.15, this.ctx.currentTime + 0.1);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(this.ctx.destination);

        osc1.start();
        osc2.start();

        this.oscillators.push(osc1, osc2);
        this.gainNodes.push(gain);
      } else {
        this.clearOscillators();
      }
      ringState = !ringState;
    };

    triggerRing();
    this.ringInterval = setInterval(triggerRing, 2000); // 2s on, 2s off cycle
  }

  playConnectedBeep() {
    this.init();
    this.stop();

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.frequency.value = 800; // Connected confirmation beep
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    setTimeout(() => {
      osc.stop();
    }, 200);
  }

  playConversationHum() {
    this.init();
    this.stop();

    // A cozy background comfort noise + low frequency oscillation for active call feel
    const osc = this.ctx.createOscillator();
    const bandpass = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.value = 130; // warm vocal/line tone

    bandpass.type = 'bandpass';
    bandpass.frequency.value = 300;
    bandpass.Q.value = 1.0;

    gain.gain.setValueAtTime(0.04, this.ctx.currentTime);

    // Subtle random frequency wobble to sound organic
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.5; // slow drift
    lfoGain.gain.value = 3.0; // wobble depth

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.ctx.destination);

    lfo.start();
    osc.start();

    this.oscillators.push(osc, lfo);
    this.gainNodes.push(gain, lfoGain);
  }

  stop() {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
    this.clearOscillators();
  }

  clearOscillators() {
    this.oscillators.forEach(o => {
      try { o.stop(); } catch (e) {}
    });
    this.oscillators = [];
    this.gainNodes = [];
  }
}

const audioSynth = new TelephonySynthesizer();


// ==========================================
// 2. DUAL-MODE BACKEND & LOCAL STORAGE SERVICE
// ==========================================
const API_BASE_URL = 'http://localhost:5000/api';

// Seed Database Structure
const SEED_DATA = {
  users: [
    { id: 'usr-sa1', name: 'Super Admin User', email: 'superadmin@callflow.com', role: 'super-admin', phone: '+919999999999', targetCalls: 0 },
    { id: 'usr-a1', name: 'Admin Manager', email: 'admin@callflow.com', role: 'admin', phone: '+918888888888', targetCalls: 0 },
    { id: 'usr-tl1', name: 'Vikram Singh (Team Lead)', email: 'tl@callflow.com', role: 'team-leader', phone: '+917777777777', targetCalls: 0 },
    { id: 'usr-c1', name: 'Rahul Sharma', email: 'caller1@callflow.com', role: 'candidate', phone: '+919876543210', targetCalls: 40 },
    { id: 'usr-c2', name: 'Priya Patel', email: 'caller2@callflow.com', role: 'candidate', phone: '+919812345678', targetCalls: 45 },
    { id: 'usr-c3', name: 'Amit Verma', email: 'caller3@callflow.com', role: 'candidate', phone: '+919898989898', targetCalls: 35 }
  ],
  leads: [
    { id: 'ld-101', name: 'Rajesh Kumar', phone: '+91 99887 76655', email: 'rajesh.kumar@gmail.com', city: 'Delhi', source: 'Website Inquiry', status: 'Pending', assignedTo: 'usr-c1' },
    { id: 'ld-102', name: 'Kavita Iyer', phone: '+91 91234 56701', email: 'kavita.iyer@yahoo.com', city: 'Mumbai', source: 'Google Ads', status: 'Interested', assignedTo: 'usr-c1' },
    { id: 'ld-103', name: 'Sandip Das', phone: '+91 93344 55667', email: 'sandip.das@outlook.com', city: 'Kolkata', source: 'Facebook Lead Ad', status: 'Callback', assignedTo: 'usr-c1', followUpDate: '2026-05-30T11:30:00.000Z' },
    { id: 'ld-104', name: 'Ayesha Khan', phone: '+91 95566 77889', email: 'ayesha.khan@rediffmail.com', city: 'Hyderabad', source: 'Direct Reference', status: 'Converted', assignedTo: 'usr-c1' },
    { id: 'ld-105', name: 'Manish Singh', phone: '+91 97788 99001', email: 'manish.singh@gmail.com', city: 'Bangalore', source: 'Website Inquiry', status: 'Not Interested', assignedTo: 'usr-c1' },
    
    { id: 'ld-106', name: 'Anjali Sharma', phone: '+91 98812 34567', email: 'anjali.sharma@gmail.com', city: 'Pune', source: 'Google Ads', status: 'Pending', assignedTo: 'usr-c2' },
    { id: 'ld-107', name: 'Deepak Rao', phone: '+91 92233 44556', email: 'deepak.rao@gmail.com', city: 'Chennai', source: 'Cold Outreach', status: 'Busy', assignedTo: 'usr-c2' },
    { id: 'ld-108', name: 'Sonia Gandhi', phone: '+91 95554 44333', email: 'sonia.g@yahoo.com', city: 'Ahmedabad', source: 'Facebook Lead Ad', status: 'Interested', assignedTo: 'usr-c2' },
    { id: 'ld-109', name: 'Vijay Mallya', phone: '+91 96667 77888', email: 'vijay.m@outlook.com', city: 'Goa', source: 'Website Inquiry', status: 'Wrong Number', assignedTo: 'usr-c2' },
    { id: 'ld-110', name: 'Pankaj Tripathi', phone: '+91 97778 88999', email: 'pankaj.t@gmail.com', city: 'Lucknow', source: 'LinkedIn Lead', status: 'Callback', assignedTo: 'usr-c2', followUpDate: '2026-06-01T15:00:00.000Z' },

    { id: 'ld-111', name: 'Tushar Kapoor', phone: '+91 98889 99000', email: 'tushar.k@gmail.com', city: 'Jaipur', source: 'Google Ads', status: 'Pending', assignedTo: 'usr-c3' },
    { id: 'ld-112', name: 'Sushmita Sen', phone: '+91 91112 22333', email: 'sush.sen@outlook.com', city: 'Indore', source: 'Website Inquiry', status: 'Interested', assignedTo: 'usr-c3' },
    { id: 'ld-113', name: 'Rohit Bal', phone: '+91 93334 44555', email: 'rohit.bal@gmail.com', city: 'Delhi', source: 'Cold Outreach', status: 'Converted', assignedTo: 'usr-c3' },
    
    // Unassigned Leads
    { id: 'ld-114', name: 'Meena Nair', phone: '+91 94445 55666', email: 'meena.nair@gmail.com', city: 'Kochi', source: 'Website Inquiry', status: 'Pending', assignedTo: null },
    { id: 'ld-115', name: 'Arjun Reddy', phone: '+91 92224 44888', email: 'arjun.reddy@gmail.com', city: 'Hyderabad', source: 'Google Ads', status: 'Pending', assignedTo: null },
    { id: 'ld-116', name: 'Simran Singh', phone: '+91 95556 66777', email: 'simran.s@yahoo.com', city: 'Chandigarh', source: 'Facebook Lead Ad', status: 'Pending', assignedTo: null },
    { id: 'ld-117', name: 'Kunal Kapoor', phone: '+91 99998 88777', email: 'kunal.k@gmail.com', city: 'Bhopal', source: 'LinkedIn Lead', status: 'Pending', assignedTo: null }
  ],
  calls: [
    { id: 'cal-201', leadId: 'ld-104', agentId: 'usr-c1', agentName: 'Rahul Sharma', leadName: 'Ayesha Khan', duration: 185, status: 'Converted', sentiment: 'Positive', summary: 'Customer was highly interested in our software product. Discussed SaaS plans and they immediately subscribed to the annual package.', notes: 'Payment verified, onboarding scheduled.', recordingUrl: '/audio/simulated_rec_1.mp3', timestamp: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString() },
    { id: 'cal-202', leadId: 'ld-105', agentId: 'usr-c1', agentName: 'Rahul Sharma', leadName: 'Manish Singh', duration: 42, status: 'Not Interested', sentiment: 'Negative', summary: 'Prospect stated they recently purchased a competing software and requested not to be called again.', notes: 'DND request registered.', recordingUrl: '/audio/simulated_rec_2.mp3', timestamp: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString() },
    { id: 'cal-203', leadId: 'ld-102', agentId: 'usr-c1', agentName: 'Rahul Sharma', leadName: 'Kavita Iyer', duration: 120, status: 'Interested', sentiment: 'Positive', summary: 'Spoke about CallFlow CRM core components. Customer wants a live demo of the Team Leader and Live Monitoring options.', notes: 'Send demo calendar link via WhatsApp.', recordingUrl: '/audio/simulated_rec_3.mp3', timestamp: new Date(Date.now() - 12 * 3600 * 1000).toISOString() },
    { id: 'cal-204', leadId: 'ld-108', agentId: 'usr-c2', agentName: 'Priya Patel', leadName: 'Sonia Gandhi', duration: 95, status: 'Interested', sentiment: 'Neutral', summary: 'Briefed customer on CRM pricing packages. She asked to share the brochure PDF over email.', notes: 'Sent proposal PDF. Follow-up tomorrow.', recordingUrl: '/audio/simulated_rec_4.mp3', timestamp: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString() },
    { id: 'cal-205', leadId: 'ld-113', agentId: 'usr-c3', agentName: 'Amit Verma', leadName: 'Rohit Bal', duration: 210, status: 'Converted', sentiment: 'Positive', summary: 'Explained CRM custom analytics reports. Customer agreed to initiate a free 14-day trial and assigned 5 users.', notes: 'Super Admin and Admin accounts activated.', recordingUrl: '/audio/simulated_rec_5.mp3', timestamp: new Date(Date.now() - 12 * 24 * 3600 * 1000).toISOString() }
  ],
  notifications: [
    { id: 'nt-1', userId: 'usr-tl1', title: 'New Lead Unassigned', message: 'A new high-priority lead Kunal Kapoor has registered from LinkedIn Leads.', read: false, timestamp: new Date(Date.now() - 3600 * 1000).toISOString() },
    { id: 'nt-2', userId: 'usr-c1', title: 'Upcoming Callback Reminder', message: 'You have a scheduled callback with Sandip Das at 11:30 AM.', read: false, timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString() },
    { id: 'nt-3', userId: 'usr-a1', title: 'Conversion Achievement!', message: 'Rahul Sharma just closed a new Converted deal with Ayesha Khan.', read: true, timestamp: new Date(Date.now() - 24 * 3600 * 1000).toISOString() }
  ],
  teams: [
    { id: 'team-1', name: 'Outbound Sales Titans', leaderId: 'usr-tl1', memberIds: ['usr-c1', 'usr-c2', 'usr-c3'] }
  ]
};

// Initialize Virtual DB if not exists
const initializeVirtualDB = () => {
  if (!localStorage.getItem('callflow_db')) {
    localStorage.setItem('callflow_db', JSON.stringify(SEED_DATA));
  }
};
initializeVirtualDB();

// Dynamic local database reader/writer
const getVirtualDB = () => JSON.parse(localStorage.getItem('callflow_db'));
const saveVirtualDB = (data) => localStorage.setItem('callflow_db', JSON.stringify(data));

// Integrated Client-Server or Fallback Mock Network Layer
const apiService = {
  isOffline: true, // Auto detects if express server is offline
  token: localStorage.getItem('callflow_token') || null,

  setToken(t) {
    this.token = t;
    if (t) localStorage.setItem('callflow_token', t);
    else localStorage.removeItem('callflow_token');
  },

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(this.token ? { 'Authorization': `Bearer ${this.token}` } : {})
    };

    try {
      // 1. Try real server
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: { ...headers, ...options.headers }
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || 'API request failed');
      }
      this.isOffline = false;
      return await res.json();
    } catch (err) {
      console.warn(`[Node.js Server Offline / Error]: Falling back to in-browser Simulated Local DB. Details:`, err.message);
      this.isOffline = true;
      return this.simulateLocal(endpoint, options);
    }
  },

  // Simulated Database endpoints in client browser
  simulateLocal(endpoint, options = {}) {
    const db = getVirtualDB();
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : {};

    // Match simulated routes
    if (endpoint === '/auth/login') {
      const { email, password } = body;
      const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (!user || password !== 'admin123' && password !== 'caller123') {
        throw new Error('Invalid email or password credentials. (Use admin123 or caller123 for demo)');
      }
      const dummyToken = `simulated-jwt-${user.id}-${Date.now()}`;
      return { success: true, token: dummyToken, user };
    }

    if (endpoint === '/auth/register') {
      const { name, email, role, phone } = body;
      const existing = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
      if (existing) throw new Error('Email already registered.');

      const newUser = {
        id: `usr-${Math.random().toString(36).substr(2, 9)}`,
        name,
        email: email.toLowerCase(),
        role: role || 'candidate',
        phone: phone || '',
        targetCalls: role === 'candidate' ? 40 : 0
      };
      db.users.push(newUser);
      
      // Auto join sales team if candidate
      if (role === 'candidate' && db.teams.length > 0) {
        db.teams[0].memberIds.push(newUser.id);
      }

      saveVirtualDB(db);
      return { success: true, token: `simulated-jwt-${newUser.id}`, user: newUser };
    }

    // Decode mock token to fetch current user
    let loggedUser = null;
    if (this.token && this.token.startsWith('simulated-jwt-')) {
      const parts = this.token.split('-');
      const uid = `${parts[2]}-${parts[3]}`; // handles usr-XXX structure
      loggedUser = db.users.find(u => u.id === uid);
    }

    if (endpoint === '/auth/me') {
      if (!loggedUser) throw new Error('Unauthorized.');
      return { success: true, user: loggedUser };
    }

    if (endpoint === '/leads') {
      if (!loggedUser) throw new Error('Unauthorized.');
      let filteredLeads = [];
      if (loggedUser.role === 'super-admin' || loggedUser.role === 'admin') {
        filteredLeads = db.leads;
      } else if (loggedUser.role === 'team-leader') {
        const team = db.teams.find(t => t.leaderId === loggedUser.id);
        filteredLeads = team 
          ? db.leads.filter(l => l.assignedTo === null || team.memberIds.includes(l.assignedTo))
          : db.leads.filter(l => l.assignedTo === null);
      } else if (loggedUser.role === 'candidate') {
        filteredLeads = db.leads.filter(l => l.assignedTo === loggedUser.id);
      }

      const usersMap = db.users.reduce((m, u) => { m[u.id] = u.name; return m; }, {});
      const hydrated = filteredLeads.map(l => ({
        ...l,
        assignedName: l.assignedTo ? (usersMap[l.assignedTo] || 'Unknown Agent') : 'Unassigned'
      }));

      return { success: true, leads: hydrated };
    }

    if (endpoint.startsWith('/leads/') && method === 'PUT') {
      const leadId = endpoint.split('/')[2];
      db.leads = db.leads.map(l => {
        if (l.id === leadId) {
          return { ...l, ...body };
        }
        return l;
      });
      saveVirtualDB(db);
      return { success: true, message: 'Lead updated.' };
    }

    if (endpoint === '/leads' && method === 'POST') {
      const newLead = {
        id: `ld-${Math.floor(Math.random() * 900) + 200}`,
        name: body.name,
        phone: body.phone,
        email: body.email || '',
        city: body.city || 'Delhi',
        source: body.source || 'Manual Entry',
        status: 'Pending',
        assignedTo: body.assignedTo || null
      };
      db.leads.push(newLead);
      saveVirtualDB(db);
      return { success: true, lead: newLead };
    }

    if (endpoint === '/leads/bulk-upload' && method === 'POST') {
      const uploaded = [];
      body.leads.forEach(l => {
        const newL = {
          id: `ld-${Math.floor(Math.random() * 900) + 200}`,
          name: l.name,
          phone: l.phone,
          email: l.email || '',
          city: l.city || 'Unknown',
          source: l.source || 'CSV Upload',
          status: 'Pending',
          assignedTo: null
        };
        db.leads.push(newL);
        uploaded.push(newL);
      });
      saveVirtualDB(db);
      return { success: true, count: uploaded.length, message: `Imported ${uploaded.length} leads.` };
    }

    if (endpoint === '/leads/assign' && method === 'POST') {
      const { type, leadIds, agentId, agentIds } = body;
      if (type === 'manual') {
        db.leads = db.leads.map(l => {
          if (leadIds.includes(l.id)) {
            return { ...l, assignedTo: agentId };
          }
          return l;
        });

        // Add notifications
        leadIds.forEach(lid => {
          const lead = db.leads.find(x => x.id === lid);
          db.notifications.push({
            id: `nt-${Math.random().toString(36).substr(2, 5)}`,
            userId: agentId,
            title: 'New Lead Assigned',
            message: `Lead ${lead.name} has been assigned to you.`,
            read: false,
            timestamp: new Date().toISOString()
          });
        });
      } else if (type === 'auto') {
        const unassigned = db.leads.filter(l => l.assignedTo === null);
        let agents = agentIds;
        if (!agents || agents.length === 0) {
          agents = db.users.filter(u => u.role === 'candidate').map(u => u.id);
        }

        unassigned.forEach((l, idx) => {
          const assigned = agents[idx % agents.length];
          l.assignedTo = assigned;
          db.notifications.push({
            id: `nt-${Math.random().toString(36).substr(2, 5)}`,
            userId: assigned,
            title: 'Auto Lead Assigned',
            message: `Lead ${l.name} auto-assigned via Round-Robin.`,
            read: false,
            timestamp: new Date().toISOString()
          });
        });
      }
      saveVirtualDB(db);
      return { success: true, message: 'Leads distributed.' };
    }

    if (endpoint === '/calls' && method === 'POST') {
      // Completing simulated call
      const { leadId, duration, status, notes, followUpDate } = body;
      const lead = db.leads.find(l => l.id === leadId);
      
      // Run AI analyses
      const score = notes.toLowerCase().includes('interested') || notes.toLowerCase().includes('good') ? 'Positive' : 
                    notes.toLowerCase().includes('busy') || notes.toLowerCase().includes('not') ? 'Negative' : 'Neutral';
      
      const newCall = {
        id: `cal-${Math.floor(Math.random() * 9000) + 1000}`,
        leadId,
        agentId: loggedUser.id,
        agentName: loggedUser.name,
        leadName: lead.name,
        duration: parseInt(duration),
        status,
        sentiment: score,
        summary: `Simulated AI: Client ${lead.name} spoke about "${notes || 'pricing plans'}". Call outcome tagged as ${status}.`,
        notes: notes || 'No comments',
        recordingUrl: `/audio/simulated_rec_${Math.floor(Math.random()*5)+1}.mp3`,
        timestamp: new Date().toISOString()
      };

      db.calls.push(newCall);

      // Update lead
      db.leads = db.leads.map(l => {
        if (l.id === leadId) {
          const updated = { ...l, status };
          if (status === 'Callback' && followUpDate) updated.followUpDate = followUpDate;
          return updated;
        }
        return l;
      });

      if (status === 'Callback' && followUpDate) {
        db.notifications.push({
          id: `nt-${Math.random().toString(36).substr(2, 5)}`,
          userId: loggedUser.id,
          title: 'Scheduled Callback',
          message: `Scheduled follow-up callback with ${lead.name}.`,
          read: false,
          timestamp: new Date().toISOString()
        });
      }

      saveVirtualDB(db);
      return { success: true, call: newCall };
    }

    if (endpoint === '/calls' && method === 'GET') {
      if (!loggedUser) throw new Error('Unauthorized.');
      let filteredCalls = [];
      if (loggedUser.role === 'super-admin' || loggedUser.role === 'admin') {
        filteredCalls = db.calls;
      } else if (loggedUser.role === 'team-leader') {
        const team = db.teams.find(t => t.leaderId === loggedUser.id);
        filteredCalls = team ? db.calls.filter(c => team.memberIds.includes(c.agentId)) : [];
      } else {
        filteredCalls = db.calls.filter(c => c.agentId === loggedUser.id);
      }

      return { success: true, calls: filteredCalls.sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp)) };
    }

    if (endpoint === '/analytics/dashboard') {
      if (!loggedUser) throw new Error('Unauthorized.');
      
      let leads = db.leads;
      let calls = db.calls;
      let users = db.users;

      if (loggedUser.role === 'team-leader') {
        const team = db.teams.find(t => t.leaderId === loggedUser.id);
        if (team) {
          leads = leads.filter(l => l.assignedTo === null || team.memberIds.includes(l.assignedTo));
          calls = calls.filter(c => team.memberIds.includes(c.agentId));
          users = users.filter(u => u.id === loggedUser.id || team.memberIds.includes(u.id));
        } else {
          leads = []; calls = []; users = [loggedUser];
        }
      } else if (loggedUser.role === 'candidate') {
        leads = leads.filter(l => l.assignedTo === loggedUser.id);
        calls = calls.filter(c => c.agentId === loggedUser.id);
        users = [loggedUser];
      }

      const totalCalls = calls.length;
      const totalLeads = leads.length;
      const totalTalkTime = calls.reduce((s, c) => s + c.duration, 0);
      const avgDuration = totalCalls > 0 ? Math.round(totalTalkTime / totalCalls) : 0;

      const statusCounts = { 'Pending': 0, 'Interested': 0, 'Callback': 0, 'Converted': 0, 'Not Interested': 0, 'Busy': 0, 'Wrong Number': 0 };
      leads.forEach(l => { if (statusCounts[l.status] !== undefined) statusCounts[l.status]++; });

      const convertedCount = statusCounts['Converted'] || 0;
      const conversionRate = totalLeads > 0 ? ((convertedCount / totalLeads) * 100).toFixed(1) : '0.0';

      const funnelData = [
        { name: 'Total Leads', value: totalLeads },
        { name: 'Contacted', value: leads.filter(l => l.status !== 'Pending').length },
        { name: 'Callbacks/Interested', value: leads.filter(l => l.status === 'Interested' || l.status === 'Callback').length },
        { name: 'Converted', value: convertedCount }
      ];

      // Call Volume Line Charts mock
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const callHistoryChart = days.map((day, idx) => ({
        name: day,
        calls: Math.floor(Math.random() * 15) + (loggedUser.role === 'candidate' ? 2 : 12)
      }));

      // Leaderboard
      const candidates = db.users.filter(u => u.role === 'candidate');
      const leaderboard = candidates.map(c => {
        const cCalls = db.calls.filter(x => x.agentId === c.id);
        return {
          id: c.id,
          name: c.name,
          calls: cCalls.length,
          talkTime: cCalls.reduce((s, x) => s + x.duration, 0),
          converted: cCalls.filter(x => x.status === 'Converted').length,
          interested: cCalls.filter(x => x.status === 'Interested').length,
          targetCalls: c.targetCalls || 40
        };
      }).sort((a,b) => b.converted - a.converted);

      const userNotifications = db.notifications
        .filter(n => n.userId === loggedUser.id)
        .sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp))
        .slice(0, 8);

      return {
        success: true,
        stats: {
          totalCalls, totalLeads, avgDuration, conversionRate,
          statusCounts, funnelData, callHistoryChart, leaderboard, userNotifications
        }
      };
    }

    throw new Error(`Simulation failed: Endpoint [${endpoint}] not found.`);
  }
};


// ==========================================
// 3. MAIN REACT APP COMPONENT
// ==========================================
function CallFlowApp() {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentPage, setCurrentPage] = useState('landing');
  const [isLoading, setIsLoading] = useState(false);
  const [isDemoPanelExpanded, setIsDemoPanelExpanded] = useState(false);
  
  // Dashboard & Work Data State
  const [leads, setLeads] = useState([]);
  const [calls, setCalls] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  
  // Telecaller Active Dialer State
  const [dialerState, setDialerState] = useState({
    isOpen: false,
    lead: null,
    status: 'idle', // idle, dialing, ringing, connected, feedback
    duration: 0,
    notes: '',
    disposition: 'Interested',
    followUpDate: ''
  });
  
  // Recording Player active audio index
  const [activeRecording, setActiveRecording] = useState(null); // { callLogDetails }
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);

  // Filters & CSV Ingest
  const [searchQuery, setSearchQuery] = useState('');
  const [tabFilter, setTabFilter] = useState('All');
  const [csvText, setCsvText] = useState('');
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showAddLeadModal, setShowAddLeadModal] = useState(false);
  const [manualLeadForm, setManualLeadForm] = useState({ name: '', phone: '', email: '', city: '', source: 'Manual Entry' });
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [targetAgentAssign, setTargetAgentAssign] = useState('');

  // Active callers monitoring
  const [activeOngoingCalls, setActiveOngoingCalls] = useState([]);

  // Time tracker for dialer session
  const timerRef = useRef(null);

  // Initialize
  useEffect(() => {
    checkActiveSession();
  }, []);

  useEffect(() => {
    if (currentUser && currentPage !== 'landing') {
      fetchCRMData();
      // Start simulated live monitor interval for Admins
      let monitorInterval;
      if (currentUser.role === 'admin' || currentUser.role === 'super-admin' || currentUser.role === 'team-leader') {
        monitorInterval = setInterval(simulateOngoingCallsActivity, 4000);
      }
      return () => clearInterval(monitorInterval);
    }
  }, [currentUser, currentPage]);

  // Telephony dialer ticking timer
  useEffect(() => {
    if (dialerState.status === 'connected') {
      timerRef.current = setInterval(() => {
        setDialerState(prev => ({ ...prev, duration: prev.duration + 1 }));
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [dialerState.status]);

  // Audio waveform visualizer interval
  useEffect(() => {
    let playInterval;
    if (isPlayingRecording && activeRecording) {
      playInterval = setInterval(() => {
        setPlaybackProgress(prev => {
          if (prev >= 100) {
            setIsPlayingRecording(false);
            return 0;
          }
          return prev + (100 / (activeRecording.duration || 30));
        });
      }, 1000);
    }
    return () => clearInterval(playInterval);
  }, [isPlayingRecording, activeRecording]);

  const checkActiveSession = async () => {
    const token = localStorage.getItem('callflow_token');
    if (token) {
      apiService.setToken(token);
      try {
        const res = await apiService.request('/auth/me');
        if (res.success) {
          setCurrentUser(res.user);
          setCurrentPage('dashboard');
        }
      } catch (err) {
        localStorage.removeItem('callflow_token');
      }
    }
  };

  const fetchCRMData = async () => {
    setIsLoading(true);
    try {
      const [leadsRes, callsRes, dashboardRes] = await Promise.all([
        apiService.request('/leads'),
        apiService.request('/calls'),
        apiService.request('/analytics/dashboard')
      ]);

      if (leadsRes.success) setLeads(leadsRes.leads);
      if (callsRes.success) setCalls(callsRes.calls);
      if (dashboardRes.success) {
        setDashboardStats(dashboardRes.stats);
        setNotifications(dashboardRes.stats.userNotifications || []);
      }
    } catch (err) {
      console.error('Error fetching CRM data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Mock server notifications or online activity on admin board
  const simulateOngoingCallsActivity = () => {
    const names = ['Amit Verma', 'Rahul Sharma', 'Priya Patel'];
    const customers = ['Aashish Rawat', 'Neha Singhal', 'Vikram Malhotra', 'Sneha Roy'];
    const statuses = ['Connected', 'Ringing', 'Live Conversation'];

    // Generate random active call
    const active = [];
    const count = Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      active.push({
        id: `act-${i}`,
        agentName: names[Math.floor(Math.random() * names.length)],
        leadName: customers[Math.floor(Math.random() * customers.length)],
        duration: Math.floor(Math.random() * 90) + 10,
        status: statuses[Math.floor(Math.random() * statuses.length)]
      });
    }
    setActiveOngoingCalls(active);
  };

  // Demo Login Helper
  const triggerDemoLogin = async (email) => {
    setIsLoading(true);
    try {
      const res = await apiService.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: email.includes('caller') ? 'caller123' : 'admin123' })
      });

      if (res.success) {
        apiService.setToken(res.token);
        setCurrentUser(res.user);
        setCurrentPage('dashboard');
        setIsDemoPanelExpanded(false);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    apiService.setToken(null);
    setCurrentUser(null);
    setCurrentPage('landing');
    audioSynth.stop();
  };

  const markAllNotificationsRead = async () => {
    try {
      await apiService.request('/notifications/read-all', { method: 'PUT' });
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    } catch (err) {}
  };

  // TELEPHONY ACTIONS
  const initiateCall = (lead) => {
    setDialerState({
      isOpen: true,
      lead,
      status: 'dialing',
      duration: 0,
      notes: '',
      disposition: 'Interested',
      followUpDate: ''
    });

    audioSynth.playRinging();

    // Move to ringing, then connected automatically for simulated interaction
    setTimeout(() => {
      setDialerState(prev => {
        if (prev.status === 'dialing') return { ...prev, status: 'ringing' };
        return prev;
      });

      setTimeout(() => {
        setDialerState(prev => {
          if (prev.status === 'ringing') {
            audioSynth.playConnectedBeep();
            // Start comfortable conversation line hum
            setTimeout(() => {
              if (audioSynth.oscillators.length === 0) {
                audioSynth.playConversationHum();
              }
            }, 300);
            return { ...prev, status: 'connected' };
          }
          return prev;
        });
      }, 3500);

    }, 2000);
  };

  const handleHangUp = () => {
    audioSynth.stop();
    setDialerState(prev => ({ ...prev, status: 'feedback' }));
  };

  const submitCallFeedback = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    audioSynth.stop();

    try {
      const res = await apiService.request('/calls', {
        method: 'POST',
        body: JSON.stringify({
          leadId: dialerState.lead.id,
          duration: dialerState.duration,
          status: dialerState.disposition,
          notes: dialerState.notes,
          followUpDate: dialerState.followUpDate ? new Date(dialerState.followUpDate).toISOString() : null
        })
      });

      if (res.success) {
        setDialerState({
          isOpen: false,
          lead: null,
          status: 'idle',
          duration: 0,
          notes: '',
          disposition: 'Interested',
          followUpDate: ''
        });
        fetchCRMData();
      }
    } catch (err) {
      alert('Error saving call details: ' + err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Recording Hub Player Controls
  const playRecordingFile = (callLog) => {
    setActiveRecording(callLog);
    setPlaybackProgress(0);
    setIsPlayingRecording(true);

    // Audio synthesizer cue connection
    audioSynth.init();
    audioSynth.stop();
    
    // Play sound hum modulated by playback progress
    audioSynth.playConversationHum();
  };

  const stopPlayback = () => {
    setIsPlayingRecording(false);
    audioSynth.stop();
  };

  // Lead allocation controls
  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!csvText.trim()) return;

    // Parse simple CSV rows "name,phone,email,city,source"
    const rows = csvText.split('\n');
    const parsedLeads = [];
    rows.forEach(r => {
      const parts = r.split(',');
      if (parts[0] && parts[1]) {
        parsedLeads.push({
          name: parts[0].trim(),
          phone: parts[1].trim(),
          email: parts[2] ? parts[2].trim() : '',
          city: parts[3] ? parts[3].trim() : 'Mumbai',
          source: parts[4] ? parts[4].trim() : 'CSV Ingest'
        });
      }
    });

    if (parsedLeads.length === 0) {
      alert('Could not parse any valid name and phone combinations.');
      return;
    }

    try {
      const res = await apiService.request('/leads/bulk-upload', {
        method: 'POST',
        body: JSON.stringify({ leads: parsedLeads })
      });
      if (res.success) {
        alert(`Successfully imported ${res.count} leads.`);
        setShowCsvModal(false);
        setCsvText('');
        fetchCRMData();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleManualLeadAdd = async (e) => {
    e.preventDefault();
    if (!manualLeadForm.name || !manualLeadForm.phone) {
      alert('Name and Phone are mandatory.');
      return;
    }
    try {
      const res = await apiService.request('/leads', {
        method: 'POST',
        body: JSON.stringify(manualLeadForm)
      });
      if (res.success) {
        setShowAddLeadModal(false);
        setManualLeadForm({ name: '', phone: '', email: '', city: '', source: 'Manual Entry' });
        fetchCRMData();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAutoDistribute = async () => {
    if (confirm('Auto distribute all unassigned leads equally among candidates via Round-Robin?')) {
      try {
        const res = await apiService.request('/leads/assign', {
          method: 'POST',
          body: JSON.stringify({ type: 'auto' })
        });
        if (res.success) {
          alert(res.message);
          fetchCRMData();
        }
      } catch (err) {
        alert(err.message);
      }
    }
  };

  const handleManualAssign = async () => {
    if (selectedLeads.length === 0 || !targetAgentAssign) {
      alert('Please select leads and an agent to distribute.');
      return;
    }
    try {
      const res = await apiService.request('/leads/assign', {
        method: 'POST',
        body: JSON.stringify({
          type: 'manual',
          leadIds: selectedLeads,
          agentId: targetAgentAssign
        })
      });
      if (res.success) {
        alert('Leads assigned successfully.');
        setSelectedLeads([]);
        setTargetAgentAssign('');
        fetchCRMData();
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleLeadSelect = (id) => {
    setSelectedLeads(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Dynamic status tag styling helper
  const getStatusBadge = (status) => {
    const classes = {
      'Pending': 'bg-slate-100 text-slate-700 border border-slate-200',
      'Interested': 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      'Callback': 'bg-amber-50 text-amber-700 border border-amber-200',
      'Converted': 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold',
      'Not Interested': 'bg-rose-50 text-rose-700 border border-rose-200',
      'Busy': 'bg-purple-50 text-purple-700 border border-purple-200',
      'Wrong Number': 'bg-orange-50 text-orange-700 border border-orange-200'
    };
    return <span className={`px-2.5 py-1 text-xs rounded-full ${classes[status] || classes['Pending']}`}>{status}</span>;
  };

  const getSentimentBadge = (sentiment) => {
    const classes = {
      'Positive': 'bg-emerald-100 text-emerald-800',
      'Negative': 'bg-rose-100 text-rose-800',
      'Neutral': 'bg-slate-100 text-slate-800'
    };
    return <span className={`px-2 py-0.5 text-xs rounded-full font-medium ${classes[sentiment] || classes['Neutral']}`}>{sentiment}</span>;
  };

  // Dynamic computation of agent targets
  const candidateUsers = useMemo(() => {
    if (!dashboardStats || !dashboardStats.leaderboard) return [];
    return dashboardStats.leaderboard;
  }, [dashboardStats]);

  // Lead spreadsheet filtering
  const filteredLeads = useMemo(() => {
    return leads.filter(l => {
      const matchesSearch = l.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            l.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            l.phone.includes(searchQuery);
      
      if (tabFilter === 'All') return matchesSearch;
      if (tabFilter === 'Unassigned') return matchesSearch && l.assignedTo === null;
      return matchesSearch && l.status === tabFilter;
    });
  }, [leads, searchQuery, tabFilter]);


  // ==========================================
  // VIEW RENDERERS
  // ==========================================
  
  // Landing Page Render
  const renderLandingPage = () => (
    <div className="min-h-screen bg-gradient-to-b from-[#f8fafc] via-[#eff6ff] to-[#ffffff]">
      {/* Top Header */}
      <nav className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-primary-500 rounded-xl flex items-center justify-center text-white font-bold font-display shadow-md shadow-primary-500/20">
            CF
          </div>
          <span className="text-xl font-bold font-display tracking-tight text-slate-800">CallFlow<span className="text-primary-500">CRM</span></span>
        </div>
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => setCurrentPage('login')} 
            className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:text-primary-600 transition"
          >
            Agent Sign In
          </button>
          <button 
            onClick={() => {
              setIsDemoPanelExpanded(true);
              document.getElementById('demo-select-panel').scrollIntoView({ behavior: 'smooth' });
            }}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-primary-500 hover:bg-primary-600 rounded-xl shadow-lg shadow-primary-500/20 transition hover-lift"
          >
            Launch Live Demo
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="max-w-7xl mx-auto px-6 pt-16 pb-20 text-center">
        <div className="inline-flex items-center space-x-2 bg-primary-50 border border-primary-100 px-3 py-1.5 rounded-full mb-6">
          <span className="w-2 h-2 rounded-full bg-primary-500 animate-ping"></span>
          <span className="text-xs font-semibold text-primary-700 tracking-wide uppercase">Interactive Web Telephony Simulator</span>
        </div>
        <h1 className="text-5xl md:text-6xl lg:text-7xl font-extrabold font-display tracking-tight text-slate-900 leading-tight max-w-4xl mx-auto">
          Smart Call Management CRM for <span className="text-primary-500 bg-gradient-to-r from-primary-600 to-indigo-600 bg-clip-text text-transparent">Modern Teams</span>
        </h1>
        <p className="mt-6 text-lg md:text-xl text-slate-500 max-w-2xl mx-auto leading-relaxed">
          Manage calls, monitor live agents, track custom audio recordings, auto-distribute leads, and maximize calling conversion inside one premium dashboard.
        </p>
        <div className="mt-10 flex flex-col sm:flex-row justify-center items-center gap-4">
          <button
            onClick={() => {
              setIsDemoPanelExpanded(true);
              // Focus demo switch
            }}
            className="w-full sm:w-auto px-8 py-4 font-semibold text-white bg-primary-500 hover:bg-primary-600 rounded-2xl shadow-xl shadow-primary-500/25 transition hover-lift text-lg flex items-center justify-center space-x-2"
          >
            <span>Start Free Trial (Instant Demo)</span>
            <i data-lucide="arrow-right" className="w-5 h-5"></i>
          </button>
          <button
            onClick={() => alert('Real telephony integration via Twilio or MyOperator API is pre-engineered in backend/routes/calls.js. Contact support@callflow.com to mount credentials.')}
            className="w-full sm:w-auto px-8 py-4 font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl shadow-md transition text-lg flex items-center justify-center space-x-2"
          >
            <span>Connect Telephony API</span>
          </button>
        </div>

        {/* Browser Mock Demo panel anchors */}
        <div id="demo-select-panel" className="mt-20 max-w-4xl mx-auto bg-white border border-slate-200/80 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-48 h-48 bg-primary-100/50 rounded-full blur-3xl -z-10"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-cyan-100/50 rounded-full blur-3xl -z-10"></div>
          
          <h3 className="text-2xl font-bold font-display text-slate-800">Select a Role to Preview Platform Modules</h3>
          <p className="mt-1 text-sm text-slate-400">Instantly experience CallFlow CRM without registration</p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <button 
              onClick={() => triggerDemoLogin('superadmin@callflow.com')}
              className="p-5 bg-slate-50 hover:bg-primary-50 border border-slate-100 hover:border-primary-200 rounded-2xl transition hover-lift flex flex-col items-center text-center"
            >
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center mb-3">
                <i data-lucide="shield-check" className="w-6 h-6"></i>
              </div>
              <span className="font-semibold text-slate-800 text-sm">Super Admin</span>
              <span className="text-xs text-slate-400 mt-1">Full control, add admins, settings</span>
            </button>

            <button 
              onClick={() => triggerDemoLogin('admin@callflow.com')}
              className="p-5 bg-slate-50 hover:bg-primary-50 border border-slate-100 hover:border-primary-200 rounded-2xl transition hover-lift flex flex-col items-center text-center"
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
                <i data-lucide="user-cog" className="w-6 h-6"></i>
              </div>
              <span className="font-semibold text-slate-800 text-sm">Admin Manager</span>
              <span className="text-xs text-slate-400 mt-1">Leads assignment, monitor records</span>
            </button>

            <button 
              onClick={() => triggerDemoLogin('tl@callflow.com')}
              className="p-5 bg-slate-50 hover:bg-primary-50 border border-slate-100 hover:border-primary-200 rounded-2xl transition hover-lift flex flex-col items-center text-center"
            >
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
                <i data-lucide="users" className="w-6 h-6"></i>
              </div>
              <span className="font-semibold text-slate-800 text-sm">Team Leader</span>
              <span className="text-xs text-slate-400 mt-1">Team metrics, callback schedules</span>
            </button>

            <button 
              onClick={() => triggerDemoLogin('caller1@callflow.com')}
              className="p-5 bg-slate-50 hover:bg-primary-50 border border-slate-100 hover:border-primary-200 rounded-2xl transition hover-lift flex flex-col items-center text-center font-bold"
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
                <div className="relative">
                  <i data-lucide="phone-call" className="w-6 h-6"></i>
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full animate-ping"></span>
                </div>
              </div>
              <span className="font-semibold text-slate-800 text-sm">Telecaller Agent</span>
              <span className="text-xs text-slate-400 mt-1">Simulated click-to-call, live dialer</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Features */}
      <section className="max-w-7xl mx-auto px-6 py-20 border-t border-slate-100">
        <h2 className="text-3xl font-bold font-display text-center text-slate-800">Advanced Integrated Features</h2>
        <p className="text-center text-slate-400 text-sm mt-1">Engineered for telecalling efficiency and reporting fidelity</p>
        
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="p-8 bg-slate-50/50 border border-slate-100 rounded-2xl">
            <div className="w-12 h-12 bg-primary-100 text-primary-600 rounded-xl flex items-center justify-center mb-6">
              <i data-lucide="headphones" className="w-6 h-6"></i>
            </div>
            <h4 className="text-lg font-bold font-display text-slate-800">Live Call Monitoring</h4>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed">
              Admins can track active telecaller connection status (Ringing, Connected, Writing notes) inside a real-time monitor grid.
            </p>
          </div>

          <div className="p-8 bg-slate-50/50 border border-slate-100 rounded-2xl">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-xl flex items-center justify-center mb-6">
              <i data-lucide="activity" className="w-6 h-6"></i>
            </div>
            <h4 className="text-lg font-bold font-display text-slate-800">Audio Telephony Synth</h4>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed">
              Click-to-call triggers simulated phone signals (ringing frequencies and line static) via Web Audio API. 
            </p>
          </div>

          <div className="p-8 bg-slate-50/50 border border-slate-100 rounded-2xl">
            <div className="w-12 h-12 bg-purple-100 text-purple-600 rounded-xl flex items-center justify-center mb-6">
              <i data-lucide="sparkles" className="w-6 h-6"></i>
            </div>
            <h4 className="text-lg font-bold font-display text-slate-800">AI Call Insights</h4>
            <p className="mt-2 text-sm text-slate-500 leading-relaxed">
              Automatic Sentiment extraction (Positive, Neutral, Negative) and smart summaries compiled on-the-fly from call logs.
            </p>
          </div>
        </div>
      </section>
    </div>
  );

  // Login Page Render
  const renderLoginPage = () => (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary-100/40 rounded-full blur-3xl -z-10"></div>
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-cyan-50/60 rounded-full blur-3xl -z-10"></div>
      
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative">
        <button 
          onClick={() => setCurrentPage('landing')}
          className="absolute top-6 left-6 text-slate-400 hover:text-slate-600"
        >
          <i data-lucide="arrow-left" className="w-5 h-5"></i>
        </button>

        <div className="text-center mt-4">
          <div className="w-12 h-12 bg-primary-500 rounded-xl flex items-center justify-center text-white font-bold font-display shadow-md shadow-primary-500/20 mx-auto">
            CF
          </div>
          <h2 className="text-2xl font-bold font-display text-slate-800 mt-4">Welcome Back</h2>
          <p className="text-sm text-slate-400 mt-1">Sign in to access your CRM workspace</p>
        </div>

        <form onSubmit={(e) => {
          e.preventDefault();
          const email = e.target.email.value;
          triggerDemoLogin(email);
        }} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Email Address</label>
            <input 
              name="email"
              type="email" 
              placeholder="e.g. caller1@callflow.com"
              required
              className="mt-1 w-full px-4 py-3 border border-slate-200 rounded-xl outline-none focus:border-primary-500 transition"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Password</label>
            <input 
              name="password"
              type="password" 
              placeholder="••••••••"
              required
              className="mt-1 w-full px-4 py-3 border border-slate-200 rounded-xl outline-none focus:border-primary-500 transition"
            />
          </div>
          <div className="flex items-center justify-between text-xs mt-2">
            <label className="flex items-center space-x-1.5 text-slate-500 cursor-pointer">
              <input type="checkbox" className="rounded text-primary-500" />
              <span>Remember me</span>
            </label>
            <a href="#" onClick={() => alert('Demo logins bypass OTP. Default passwords: "caller123" for agents, "admin123" for admins.')} className="text-primary-500 font-semibold hover:underline">Forgot password?</a>
          </div>

          <button 
            type="submit" 
            className="w-full mt-2 py-3 bg-primary-500 hover:bg-primary-600 text-white font-semibold rounded-xl shadow-lg shadow-primary-500/25 transition hover-lift"
          >
            Authenticate Platform
          </button>
        </form>

        <div className="mt-6 border-t border-slate-100 pt-6 text-center">
          <p className="text-xs text-slate-400">Bypass credentials via quick select panel below:</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button onClick={() => triggerDemoLogin('superadmin@callflow.com')} className="px-2.5 py-1 text-[10px] font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-md transition">Super Admin</button>
            <button onClick={() => triggerDemoLogin('admin@callflow.com')} className="px-2.5 py-1 text-[10px] font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-md transition">Admin</button>
            <button onClick={() => triggerDemoLogin('tl@callflow.com')} className="px-2.5 py-1 text-[10px] font-semibold bg-amber-50 text-amber-700 hover:bg-amber-100 rounded-md transition">Team Lead</button>
            <button onClick={() => triggerDemoLogin('caller1@callflow.com')} className="px-2.5 py-1 text-[10px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-md transition"> Rahul (Telecaller)</button>
          </div>
        </div>
      </div>
    </div>
  );

  // App Master Shell layout
  const renderAppShell = (content) => {
    const isOffline = apiService.isOffline;
    return (
      <div className="min-h-screen bg-[#f8fafc] flex">
        {/* Dynamic Sidebar */}
        <aside className="w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col shrink-0">
          <div className="p-6 border-b border-slate-800 flex items-center space-x-3">
            <div className="w-8 h-8 bg-primary-500 rounded-lg flex items-center justify-center text-white font-bold font-display shadow-md shadow-primary-500/20">
              CF
            </div>
            <span className="text-lg font-bold font-display tracking-tight text-white">CallFlow<span className="text-primary-500">CRM</span></span>
          </div>

          <div className="px-4 py-4">
            <div className="flex items-center space-x-3 bg-slate-800/60 border border-slate-700/50 p-3 rounded-xl">
              <div className="w-10 h-10 rounded-full bg-primary-600 text-white flex items-center justify-center font-bold">
                {currentUser.name.charAt(0)}
              </div>
              <div className="overflow-hidden">
                <h5 className="font-semibold text-sm text-white truncate">{currentUser.name}</h5>
                <span className="text-[10px] text-primary-400 uppercase font-semibold tracking-wider">{currentUser.role}</span>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 px-3 space-y-1.5">
            <button 
              onClick={() => setCurrentPage('dashboard')} 
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${currentPage === 'dashboard' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/15' : 'hover:bg-slate-800 text-slate-400 hover:text-slate-100'}`}
            >
              <i data-lucide="layout-dashboard" className="w-4 h-4"></i>
              <span>Dashboard</span>
            </button>

            <button 
              onClick={() => setCurrentPage('leads')} 
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${currentPage === 'leads' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/15' : 'hover:bg-slate-800 text-slate-400 hover:text-slate-100'}`}
            >
              <i data-lucide="folder-open" className="w-4 h-4"></i>
              <span>Leads Management</span>
            </button>

            <button 
              onClick={() => setCurrentPage('recordings')} 
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${currentPage === 'recordings' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/15' : 'hover:bg-slate-800 text-slate-400 hover:text-slate-100'}`}
            >
              <i data-lucide="library" className="w-4 h-4"></i>
              <span>Call Recordings Hub</span>
            </button>

            <button 
              onClick={() => setCurrentPage('analytics')} 
              className={`w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm font-semibold transition ${currentPage === 'analytics' ? 'bg-primary-600 text-white shadow-lg shadow-primary-600/15' : 'hover:bg-slate-800 text-slate-400 hover:text-slate-100'}`}
            >
              <i data-lucide="trending-up" className="w-4 h-4"></i>
              <span>Reports & Analytics</span>
            </button>

            {/* Role Restricted Items */}
            {(currentUser.role === 'admin' || currentUser.role === 'super-admin') && (
              <button 
                onClick={() => alert('Subscription CRM multi-license triggers and device login monitoring module activated.')}
                className="w-full flex items-center space-x-3 px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition"
              >
                <i data-lucide="users" className="w-4 h-4"></i>
                <span>Team & Agents</span>
              </button>
            )}
          </nav>

          {/* Database Mode Tag */}
          <div className="p-4 border-t border-slate-800 text-center">
            <div className="inline-flex items-center space-x-1.5 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/50">
              <span className={`w-2 h-2 rounded-full ${isOffline ? 'bg-amber-500' : 'bg-emerald-500'}`}></span>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{isOffline ? 'Virtual Local Mode' : 'Connected API Node'}</span>
            </div>
            
            <button 
              onClick={handleLogout}
              className="mt-4 w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:bg-rose-500/10 transition border border-rose-500/20"
            >
              <i data-lucide="log-out" className="w-4 h-4"></i>
              <span>Sign Out Session</span>
            </button>
          </div>
        </aside>

        {/* Workspace Area */}
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
          {/* Top Navbar */}
          <header className="bg-white border-b border-slate-200/80 px-8 py-4 flex items-center justify-between shrink-0">
            <div>
              <h2 className="text-xl font-bold font-display text-slate-800 capitalize">{currentPage} Panel</h2>
              <p className="text-xs text-slate-400">Outbound calling workflows and telemetry statistics</p>
            </div>

            <div className="flex items-center space-x-4">
              {/* Notification Center */}
              <div className="relative">
                <button 
                  onClick={markAllNotificationsRead}
                  className="w-10 h-10 bg-slate-50 hover:bg-slate-100 rounded-xl flex items-center justify-center border border-slate-200/80 transition relative"
                >
                  <i data-lucide="bell" className="w-5 h-5 text-slate-600"></i>
                  {notifications.filter(n => !n.read).length > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 border-2 border-white rounded-full text-[9px] font-extrabold text-white flex items-center justify-center">
                      {notifications.filter(n => !n.read).length}
                    </span>
                  )}
                </button>
              </div>

              <div className="h-8 w-px bg-slate-200"></div>

              <button 
                onClick={() => setIsDemoPanelExpanded(!isDemoPanelExpanded)}
                className="px-4 py-2 text-xs font-semibold bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200/80 rounded-xl transition flex items-center space-x-1.5"
              >
                <i data-lucide="sparkles" className="w-3.5 h-3.5"></i>
                <span>Quick Switch Roles</span>
              </button>
            </div>
          </header>

          {/* Quick-Switch Demo Panel */}
          {isDemoPanelExpanded && (
            <div className="bg-primary-50 border-b border-primary-100 px-8 py-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-primary-700">Demonstration Quick-Switch:</span>
              <button onClick={() => triggerDemoLogin('superadmin@callflow.com')} className="px-3 py-1.5 text-xs font-semibold bg-purple-600 text-white rounded-lg shadow transition">Super Admin</button>
              <button onClick={() => triggerDemoLogin('admin@callflow.com')} className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg shadow transition">Admin</button>
              <button onClick={() => triggerDemoLogin('tl@callflow.com')} className="px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg shadow transition">Team Leader</button>
              <button onClick={() => triggerDemoLogin('caller1@callflow.com')} className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg shadow transition">Rahul (Telecaller)</button>
              <button onClick={() => triggerDemoLogin('caller2@callflow.com')} className="px-3 py-1.5 text-xs font-semibold bg-cyan-600 text-white rounded-lg shadow transition">Priya (Telecaller)</button>
            </div>
          )}

          {/* View Router */}
          <div className="flex-1 p-8">
            {content}
          </div>
        </main>
      </div>
    );
  };

  // 1. DASHBOARD VIEW (Roles context changes layout)
  const renderDashboard = () => {
    if (!dashboardStats) return (
      <div className="flex items-center justify-center h-96">
        <div className="w-10 h-10 border-4 border-primary-200 border-t-primary-500 rounded-full animate-spin"></div>
      </div>
    );

    const stats = dashboardStats;

    // Render Candidate Agent Dashboard
    if (currentUser.role === 'candidate') {
      const selfPerformance = candidateUsers.find(x => x.id === currentUser.id) || { calls: 0, talkTime: 0, converted: 0, targetCalls: 40 };
      const pendingCalls = leads.filter(l => l.status === 'Pending').length;

      return (
        <div className="space-y-8 fade-in">
          {/* Daily Status Banner */}
          <div className="bg-gradient-to-r from-primary-600 to-indigo-600 text-white rounded-3xl p-8 shadow-xl shadow-primary-600/10 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full translate-x-20 -translate-y-20"></div>
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h3 className="text-2xl font-bold font-display">Hello, {currentUser.name}!</h3>
                <p className="text-primary-100 text-sm mt-1">Ready for today's calls? Your daily target is active. Keep talk time quality high!</p>
              </div>
              <button 
                onClick={() => setCurrentPage('leads')}
                className="self-start md:self-auto bg-white text-primary-700 font-semibold px-6 py-3 rounded-2xl shadow-md transition hover-lift text-sm flex items-center space-x-2"
              >
                <span>Call Assigned Leads</span>
                <i data-lucide="arrow-right" className="w-4 h-4"></i>
              </button>
            </div>
          </div>

          {/* Telecaller Quick KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <i data-lucide="phone-call" className="w-6 h-6"></i>
              </div>
              <div>
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Today's Calls</span>
                <span className="text-2xl font-bold font-display text-slate-800">{selfPerformance.calls}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <i data-lucide="clock" className="w-6 h-6"></i>
              </div>
              <div>
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Talk Duration</span>
                <span className="text-2xl font-bold font-display text-slate-800">{Math.round(selfPerformance.talkTime / 60)} min</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <i data-lucide="shield-check" className="w-6 h-6"></i>
              </div>
              <div>
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Converted Deals</span>
                <span className="text-2xl font-bold font-display text-slate-800">{selfPerformance.converted}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4">
              <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-600 flex items-center justify-center shrink-0">
                <i data-lucide="folder-check" className="w-6 h-6"></i>
              </div>
              <div>
                <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Remaining Leads</span>
                <span className="text-2xl font-bold font-display text-slate-800">{pendingCalls}</span>
              </div>
            </div>
          </div>

          {/* Target Trackers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
              <h3 className="text-lg font-bold font-display text-slate-800">Target Progress</h3>
              <p className="text-xs text-slate-400">Visual progress indicator relative to target quota</p>
              
              <div className="mt-8 space-y-6">
                <div>
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-700 mb-2">
                    <span>Call Count Quota</span>
                    <span>{selfPerformance.calls} / {selfPerformance.targetCalls} Calls</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3">
                    <div 
                      className="bg-primary-500 h-3 rounded-full transition-all duration-500" 
                      style={{ width: `${Math.min((selfPerformance.calls / selfPerformance.targetCalls) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-700 mb-2">
                    <span>Conversion Target</span>
                    <span>{selfPerformance.converted} / 8 Closed</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3">
                    <div 
                      className="bg-emerald-500 h-3 rounded-full transition-all duration-500" 
                      style={{ width: `${Math.min((selfPerformance.converted / 8) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>

            {/* User notifications feed */}
            <div className="bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
              <h3 className="text-lg font-bold font-display text-slate-800">Alerts & Activity</h3>
              <div className="mt-4 space-y-4 max-h-56 overflow-y-auto pr-2">
                {notifications.map((n, i) => (
                  <div key={i} className={`p-3.5 rounded-xl border transition ${n.read ? 'bg-slate-50/50 border-slate-100' : 'bg-primary-50/60 border-primary-100'}`}>
                    <h5 className="font-bold text-xs text-slate-700">{n.title}</h5>
                    <p className="text-[11px] text-slate-500 mt-1">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Render Admin/Super Admin Dashboard Layout
    return (
      <div className="space-y-8 fade-in">
        {/* KPI Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4 hover-lift">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <i data-lucide="phone-call" className="w-6 h-6"></i>
            </div>
            <div>
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Total Calls logged</span>
              <span className="text-2xl font-bold font-display text-slate-800">{stats.totalCalls}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4 hover-lift">
            <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <i data-lucide="users" className="w-6 h-6"></i>
            </div>
            <div>
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Total Active Leads</span>
              <span className="text-2xl font-bold font-display text-slate-800">{stats.totalLeads}</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4 hover-lift">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <i data-lucide="clock" className="w-6 h-6"></i>
            </div>
            <div>
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Avg Call Duration</span>
              <span className="text-2xl font-bold font-display text-slate-800">{stats.avgDuration} sec</span>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex items-center space-x-4 hover-lift">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <i data-lucide="target" className="w-6 h-6"></i>
            </div>
            <div>
              <span className="text-xs text-slate-400 font-semibold uppercase tracking-wider block">Conversion rate</span>
              <span className="text-2xl font-bold font-display text-slate-800">{stats.conversionRate}%</span>
            </div>
          </div>
        </div>

        {/* Live Call Monitoring (Telecalling specific module) */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 live-pulse"></span>
                <h3 className="text-lg font-bold font-display text-slate-800">Live Call Monitoring Dashboard</h3>
              </div>
              <p className="text-xs text-slate-400 mt-1">Real-time status updates of agents currently making outbound calls</p>
            </div>
            <div className="px-3.5 py-1.5 bg-slate-50 border border-slate-200/80 text-[10px] uppercase font-bold tracking-wider rounded-xl text-slate-600">
              System polling: 4s intervals
            </div>
          </div>

          {activeOngoingCalls.length === 0 ? (
            <div className="mt-8 p-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center">
              <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mx-auto text-slate-400">
                <i data-lucide="phone-off" className="w-6 h-6"></i>
              </div>
              <h5 className="font-bold text-slate-700 mt-4 text-sm">No ongoing calls currently active</h5>
              <p className="text-xs text-slate-400 mt-1">Log in as a Telecaller in a new window or switch roles to initiate a click-to-call session!</p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {activeOngoingCalls.map((ac, idx) => (
                <div key={idx} className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm hover:border-primary-200 transition">
                  <div className="flex justify-between items-start">
                    <span className="font-semibold text-slate-800 text-sm block">{ac.agentName}</span>
                    <span className="text-[10px] bg-primary-50 text-primary-700 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider animate-pulse">{ac.status}</span>
                  </div>
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                    <div className="flex justify-between">
                      <span>Calling Customer:</span>
                      <span className="font-semibold text-slate-700">{ac.leadName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Duration:</span>
                      <span className="font-semibold text-primary-600 font-display">{ac.duration}s</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Charts & Lead conversion statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Custom SVG Line Chart */}
          <div className="md:col-span-2 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
            <h3 className="text-lg font-bold font-display text-slate-800">Weekly Call Volumetrics</h3>
            <p className="text-xs text-slate-400">Simulated aggregation of daily outgoing call logs</p>

            <div className="mt-8 h-64 flex items-end justify-between px-4 pb-4 border-b border-l border-slate-200">
              {stats.callHistoryChart.map((d, i) => (
                <div key={i} className="flex flex-col items-center group w-1/8 relative">
                  <div className="absolute bottom-full mb-2 bg-slate-900 text-white text-[10px] font-bold px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition whitespace-nowrap shadow z-10">
                    {d.calls} Calls
                  </div>
                  <div 
                    className="bg-primary-500 hover:bg-primary-600 w-8 sm:w-10 rounded-t-lg transition-all duration-500 shadow-md shadow-primary-500/10"
                    style={{ height: `${d.calls * 12}px`, minHeight: '10px' }}
                  ></div>
                  <span className="text-xs font-semibold text-slate-400 mt-3 block">{d.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Leads Distribution (Circle graph) */}
          <div className="bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="text-lg font-bold font-display text-slate-800">Lead Status Spreads</h3>
              <p className="text-xs text-slate-400">Breakdown of ingested customer contacts</p>
            </div>

            <div className="mt-6 flex flex-col justify-center space-y-4">
              {Object.keys(stats.statusCounts).map((status, i) => {
                const count = stats.statusCounts[status];
                const percentage = stats.totalLeads > 0 ? ((count / stats.totalLeads) * 100).toFixed(0) : 0;
                if (count === 0) return null;
                
                const barColors = {
                  'Pending': 'bg-slate-400',
                  'Interested': 'bg-emerald-500',
                  'Callback': 'bg-amber-500',
                  'Converted': 'bg-blue-500',
                  'Not Interested': 'bg-rose-500',
                  'Busy': 'bg-purple-500',
                  'Wrong Number': 'bg-orange-500'
                };

                return (
                  <div key={i} className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex justify-between font-semibold">
                      <span>{status}</span>
                      <span>{count} ({percentage}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className={`h-2 rounded-full ${barColors[status] || 'bg-slate-400'}`} style={{ width: `${percentage}%` }}></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Top Agent Leaderboard */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
          <h3 className="text-lg font-bold font-display text-slate-800">Telecaller Leaderboard</h3>
          <p className="text-xs text-slate-400">Performance rankings based on converted SaaS subscriptions</p>

          <div className="mt-8 overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-4 font-semibold">Rank</th>
                  <th className="py-4 font-semibold">Agent Name</th>
                  <th className="py-4 font-semibold text-center">Total Calls</th>
                  <th className="py-4 font-semibold text-center">Talk Time</th>
                  <th className="py-4 font-semibold text-center">Converted</th>
                  <th className="py-4 font-semibold text-center">Call Target Quota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {stats.leaderboard.map((a, i) => (
                  <tr key={i} className="hover:bg-slate-50/50 transition">
                    <td className="py-4">
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${i === 0 ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20' : i === 1 ? 'bg-slate-300/30 text-slate-600 border' : 'bg-slate-100 text-slate-500'}`}>
                        {i + 1}
                      </span>
                    </td>
                    <td className="py-4 font-bold text-slate-700">{a.name}</td>
                    <td className="py-4 text-center">{a.calls}</td>
                    <td className="py-4 text-center font-display">{Math.round(a.talkTime / 60)} mins</td>
                    <td className="py-4 text-center">
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold border border-emerald-200/80 rounded-full">{a.converted}</span>
                    </td>
                    <td className="py-4 text-center">
                      <div className="flex items-center justify-center space-x-2">
                        <span className="font-semibold text-slate-700">{Math.min(Math.round((a.calls / a.targetCalls) * 100), 100)}%</span>
                        <div className="w-16 bg-slate-100 h-1.5 rounded-full overflow-hidden inline-block">
                          <div className="bg-primary-500 h-1.5 rounded-full" style={{ width: `${Math.min((a.calls / a.targetCalls) * 100, 100)}%` }}></div>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // 2. LEADS MANAGEMENT SPREADSHEET VIEW
  const renderLeads = () => {
    const isSpecialPrivilege = currentUser.role === 'admin' || currentUser.role === 'super-admin' || currentUser.role === 'team-leader';

    return (
      <div className="space-y-6 fade-in">
        {/* Bulk tools banner */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {['All', 'Pending', 'Interested', 'Callback', 'Converted', 'Not Interested', 'Unassigned'].map((tab) => (
              <button 
                key={tab} 
                onClick={() => setTabFilter(tab)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border transition ${tabFilter === tab ? 'bg-primary-500 text-white border-primary-500 shadow-md shadow-primary-500/10' : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'}`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {isSpecialPrivilege && (
              <>
                <button 
                  onClick={() => setShowCsvModal(true)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition flex items-center space-x-1.5"
                >
                  <i data-lucide="upload" className="w-4 h-4"></i>
                  <span>CSV Bulk Import</span>
                </button>
                <button 
                  onClick={() => setShowAddLeadModal(true)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition flex items-center space-x-1.5"
                >
                  <i data-lucide="plus" className="w-4 h-4"></i>
                  <span>Add Lead</span>
                </button>
                <button 
                  onClick={handleAutoDistribute}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-primary-500 hover:bg-primary-600 rounded-xl shadow transition flex items-center space-x-1.5"
                >
                  <i data-lucide="refresh-cw" className="w-4 h-4"></i>
                  <span>Auto Distribute Leads</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Lead selection controls */}
        {isSpecialPrivilege && selectedLeads.length > 0 && (
          <div className="bg-primary-50 border border-primary-100 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <span className="text-xs font-bold text-primary-700">{selectedLeads.length} leads selected for mapping:</span>
            <div className="flex items-center gap-3">
              <select 
                value={targetAgentAssign} 
                onChange={(e) => setTargetAgentAssign(e.target.value)}
                className="px-3 py-2 text-xs border border-primary-200 rounded-xl bg-white outline-none"
              >
                <option value="">-- Choose Target Agent --</option>
                {candidateUsers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button 
                onClick={handleManualAssign}
                className="px-4 py-2 text-xs font-bold bg-primary-600 text-white rounded-xl shadow"
              >
                Map Selected Leads
              </button>
            </div>
          </div>
        )}

        {/* Spreadsheet container */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm">
          {/* Search bar */}
          <div className="flex items-center space-x-3 mb-6">
            <div className="relative flex-1 max-w-md">
              <i data-lucide="search" className="w-4 h-4 text-slate-400 absolute top-3.5 left-4"></i>
              <input 
                type="text" 
                placeholder="Search leads by name, city, phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200/80 rounded-xl outline-none focus:bg-white focus:border-primary-500 transition text-sm"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  {isSpecialPrivilege && <th className="py-4 w-10">Select</th>}
                  <th className="py-4">Lead Name</th>
                  <th className="py-4">Phone Number</th>
                  <th className="py-4">Location</th>
                  <th className="py-4">Source</th>
                  <th className="py-4">Assigned Agent</th>
                  <th className="py-4">Status</th>
                  <th className="py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {filteredLeads.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400 text-xs font-medium">
                      No matching leads found for this search filter.
                    </td>
                  </tr>
                ) : (
                  filteredLeads.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/50 transition">
                      {isSpecialPrivilege && (
                        <td className="py-4">
                          <input 
                            type="checkbox" 
                            checked={selectedLeads.includes(l.id)}
                            onChange={() => toggleLeadSelect(l.id)}
                            className="rounded text-primary-500" 
                          />
                        </td>
                      )}
                      <td className="py-4 font-bold text-slate-700">{l.name}</td>
                      <td className="py-4 font-mono text-xs">{l.phone}</td>
                      <td className="py-4">{l.city}</td>
                      <td className="py-4 text-xs font-semibold text-slate-400">{l.source}</td>
                      <td className="py-4 text-xs font-semibold text-slate-500">{l.assignedName}</td>
                      <td className="py-4">{getStatusBadge(l.status)}</td>
                      <td className="py-4 text-right">
                        {currentUser.role === 'candidate' ? (
                          <button 
                            onClick={() => initiateCall(l)}
                            className="px-4 py-2 bg-primary-500 hover:bg-primary-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-primary-500/10 hover-lift transition flex items-center space-x-1.5 ml-auto"
                          >
                            <i data-lucide="phone-call" className="w-3.5 h-3.5"></i>
                            <span>Call</span>
                          </button>
                        ) : (
                          <button 
                            onClick={() => alert(`Call logs, recording tracks, and historic disposition summaries for lead [${l.name}] are stored in database models.`)}
                            className="text-primary-500 font-semibold text-xs hover:underline"
                          >
                            Inspection Log
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* CSV Modal */}
        {showCsvModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="w-full max-w-lg bg-white rounded-3xl p-8 shadow-2xl border border-slate-200">
              <h3 className="text-xl font-bold font-display text-slate-800">CSV Bulk Ingestion</h3>
              <p className="text-xs text-slate-400 mt-1">Paste lead spreadsheet rows in comma separated format (one per line):</p>
              
              <div className="mt-4 p-3 bg-slate-50 border rounded-xl text-[10px] font-mono text-slate-500">
                Format: Name, Phone, Email, City, Source<br />
                Example: Vijay Mallya, +919999988888, vijay@mallya.com, Goa, Cold Call
              </div>

              <form onSubmit={handleBulkUpload} className="mt-6 space-y-4">
                <textarea 
                  rows="6"
                  placeholder="Paste csv content..."
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full p-4 border rounded-xl outline-none focus:border-primary-500 font-mono text-xs"
                ></textarea>
                <div className="flex justify-end gap-3 pt-4">
                  <button 
                    type="button" 
                    onClick={() => setShowCsvModal(false)}
                    className="px-5 py-2.5 text-xs font-bold text-slate-500 bg-slate-50 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="px-5 py-2.5 text-xs font-bold text-white bg-primary-500 hover:bg-primary-600 rounded-xl"
                  >
                    Upload Leads
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Manual Add Lead Modal */}
        {showAddLeadModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-200">
              <h3 className="text-xl font-bold font-display text-slate-800">Add Lead Manually</h3>
              <p className="text-xs text-slate-400 mt-1">Enter single customer details for telecalling pipeline:</p>

              <form onSubmit={handleManualLeadAdd} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500">Lead Name *</label>
                  <input 
                    type="text" 
                    required 
                    value={manualLeadForm.name}
                    onChange={(e) => setManualLeadForm({...manualLeadForm, name: e.target.value})}
                    className="mt-1 w-full px-4 py-3 border rounded-xl text-sm outline-none focus:border-primary-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500">Phone Number *</label>
                  <input 
                    type="text" 
                    required 
                    value={manualLeadForm.phone}
                    onChange={(e) => setManualLeadForm({...manualLeadForm, phone: e.target.value})}
                    className="mt-1 w-full px-4 py-3 border rounded-xl text-sm outline-none focus:border-primary-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500">Email Address</label>
                  <input 
                    type="email" 
                    value={manualLeadForm.email}
                    onChange={(e) => setManualLeadForm({...manualLeadForm, email: e.target.value})}
                    className="mt-1 w-full px-4 py-3 border rounded-xl text-sm outline-none focus:border-primary-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500">City</label>
                  <input 
                    type="text" 
                    value={manualLeadForm.city}
                    onChange={(e) => setManualLeadForm({...manualLeadForm, city: e.target.value})}
                    className="mt-1 w-full px-4 py-3 border rounded-xl text-sm outline-none focus:border-primary-500" 
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button 
                    type="button" 
                    onClick={() => setShowAddLeadModal(false)}
                    className="px-5 py-2.5 text-xs font-bold text-slate-500 bg-slate-50 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="px-5 py-2.5 text-xs font-bold text-white bg-primary-500 hover:bg-primary-600 rounded-xl"
                  >
                    Save Lead
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  };

  // 3. RECORDINGS HUB VIEW
  const renderRecordings = () => (
    <div className="space-y-6 fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Hand: Custom Visualizer Waveform Block */}
        <div className="lg:col-span-1 bg-slate-900 text-white rounded-3xl p-8 shadow-xl flex flex-col justify-between h-96 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary-500/10 rounded-full blur-2xl"></div>
          
          <div>
            <h3 className="text-xl font-bold font-display">Audio Visualizer</h3>
            <p className="text-[10px] text-slate-400 mt-1">Telemetry generated sound waves of call recordings</p>
          </div>

          {activeRecording ? (
            <div className="space-y-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center font-bold">
                  {activeRecording.leadName.charAt(0)}
                </div>
                <div>
                  <h4 className="font-bold text-sm leading-tight text-white">{activeRecording.leadName}</h4>
                  <span className="text-[9px] text-primary-400 block mt-0.5 uppercase tracking-wide">Agent: {activeRecording.agentName}</span>
                </div>
              </div>

              {/* Graphical Waveform bounces */}
              <div className="h-16 flex items-end justify-center space-x-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => (
                  <div 
                    key={x} 
                    className={`w-1 bg-primary-500 rounded-full ${isPlayingRecording ? 'wave-bar' : 'h-3'}`}
                    style={{ 
                      height: isPlayingRecording ? undefined : `${Math.floor(Math.random() * 20) + 10}px`,
                      animationDelay: isPlayingRecording ? `${x * 0.08}s` : undefined 
                    }}
                  ></div>
                ))}
              </div>

              {/* Progress Slider */}
              <div className="space-y-2">
                <div className="w-full bg-slate-800 rounded-full h-1">
                  <div className="bg-primary-500 h-1 rounded-full transition-all duration-300" style={{ width: `${playbackProgress}%` }}></div>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>00:{Math.floor((playbackProgress / 100) * activeRecording.duration).toString().padStart(2, '0')}</span>
                  <span>00:{activeRecording.duration}s</span>
                </div>
              </div>

              {/* Controller buttons */}
              <div className="flex justify-center space-x-4">
                {isPlayingRecording ? (
                  <button 
                    onClick={stopPlayback}
                    className="w-12 h-12 bg-rose-600 hover:bg-rose-700 text-white rounded-full flex items-center justify-center transition shadow-lg shadow-rose-600/20"
                  >
                    <i data-lucide="square" className="w-5 h-5"></i>
                  </button>
                ) : (
                  <button 
                    onClick={() => playRecordingFile(activeRecording)}
                    className="w-12 h-12 bg-primary-500 hover:bg-primary-600 text-white rounded-full flex items-center justify-center transition shadow-lg shadow-primary-500/20"
                  >
                    <i data-lucide="play" className="w-5 h-5"></i>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center">
              <i data-lucide="music" className="w-10 h-10 text-slate-700 animate-pulse"></i>
              <p className="text-xs text-slate-500 mt-4 leading-relaxed">
                Click the Play trigger next to any call record on the right to load waveform visualizer.
              </p>
            </div>
          )}
        </div>

        {/* Right Hand: Interactive Table list */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-3xl p-6 shadow-sm overflow-hidden flex flex-col">
          <div className="mb-6">
            <h3 className="text-lg font-bold font-display text-slate-800">Outbound Recording Vault</h3>
            <p className="text-xs text-slate-400 mt-1">Play back logs, read AI descriptions, and inspect agent sentiment rankings</p>
          </div>

          <div className="overflow-y-auto max-h-[500px] divide-y divide-slate-100 pr-2">
            {calls.length === 0 ? (
              <p className="text-center py-12 text-slate-400 text-xs">No call recordings stored in database yet.</p>
            ) : (
              calls.map((c) => (
                <div key={c.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center space-x-3 flex-wrap gap-2">
                      <span className="font-bold text-slate-800 text-sm">{c.leadName}</span>
                      <span className="text-[10px] text-slate-400">Agent: {c.agentName}</span>
                      {getSentimentBadge(c.sentiment)}
                    </div>
                    
                    <p className="text-xs text-slate-600 font-semibold italic bg-slate-50 p-2.5 rounded-xl border border-slate-100">{c.summary}</p>
                    
                    <div className="flex items-center space-x-4 text-[10px] font-semibold text-slate-400">
                      <span className="flex items-center space-x-1"><i data-lucide="clock" className="w-3.5 h-3.5"></i> <span>00:{c.duration}s</span></span>
                      <span>•</span>
                      <span>{new Date(c.timestamp).toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 self-end sm:self-auto">
                    <button 
                      onClick={() => playRecordingFile(c)}
                      className="w-10 h-10 bg-primary-50 hover:bg-primary-100 text-primary-600 rounded-xl flex items-center justify-center transition border border-primary-100"
                    >
                      <i data-lucide="play" className="w-4 h-4"></i>
                    </button>
                    <button 
                      onClick={() => alert(`Initiating mock download callflow_rec_${c.id}.mp3... (Waveform Synthesizer compiles binary dynamically)`)}
                      className="w-10 h-10 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-xl flex items-center justify-center transition border"
                    >
                      <i data-lucide="download" className="w-4 h-4"></i>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );

  // 4. REPORTS & ANALYTICS VIEW
  const renderAnalytics = () => {
    if (!dashboardStats) return null;
    const stats = dashboardStats;

    return (
      <div className="space-y-8 fade-in">
        {/* Dynamic Funnel & Conversion Funnel Chart */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="md:col-span-2 bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
            <h3 className="text-lg font-bold font-display text-slate-800">Lead Conversion Pipeline (Funnel)</h3>
            <p className="text-xs text-slate-400">Efficiency transition stats from ingested records to Converted customers</p>

            <div className="mt-8 space-y-6">
              {stats.funnelData.map((f, i) => {
                const max = stats.funnelData[0].value || 1;
                const percentage = ((f.value / max) * 100).toFixed(0);
                
                const barGradients = [
                  'from-blue-600 to-primary-500',
                  'from-cyan-600 to-cyan-500',
                  'from-amber-600 to-amber-500',
                  'from-emerald-600 to-emerald-500'
                ];

                return (
                  <div key={i} className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-600 font-bold">
                      <span>{f.name}</span>
                      <span>{f.value} leads ({percentage}%)</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-2xl h-8 overflow-hidden relative shadow-inner">
                      <div 
                        className={`bg-gradient-to-r ${barGradients[i]} h-8 rounded-2xl transition-all duration-500 flex items-center pl-4 text-white text-[10px] font-bold shadow-md`}
                        style={{ width: `${percentage}%` }}
                      >
                        {percentage}% Yield
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick PDF report generator */}
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 text-white rounded-3xl p-8 shadow-xl flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 bg-primary-600 text-white rounded-xl flex items-center justify-center mb-6 shadow-md shadow-primary-600/20">
                <i data-lucide="file-text" className="w-6 h-6"></i>
              </div>
              <h3 className="text-xl font-bold font-display">Export Reports</h3>
              <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                Compile telecalling logs, agent rankings, lead status distributions, and conversion funnel matrices into standard CSV or formatted PDF sheets.
              </p>
            </div>
            
            <div className="space-y-3 pt-6 border-t border-slate-800">
              <button 
                onClick={() => alert('Compiling call stats... Exporting premium callflow_report_2026.pdf (CSV layout generated in backend/routes/analytics.js)')}
                className="w-full py-3 bg-primary-600 hover:bg-primary-500 font-semibold rounded-xl text-xs transition shadow-lg shadow-primary-600/10 hover-lift flex items-center justify-center space-x-2"
              >
                <i data-lucide="download" className="w-4 h-4"></i>
                <span>Download PDF Summary</span>
              </button>
              <button 
                onClick={() => alert('Generating spreadsheet... Exporting callflow_leads_db.csv.')}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 font-semibold rounded-xl text-xs transition flex items-center justify-center space-x-2 border border-slate-700/50"
              >
                <i data-lucide="file-spreadsheet" className="w-4 h-4"></i>
                <span>Download CSV Raw Leads</span>
              </button>
            </div>
          </div>
        </div>

        {/* Campaign Metrics Leaderboard Details */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-8 shadow-sm">
          <h3 className="text-lg font-bold font-display text-slate-800">Detailed Telecalling Performance Matrix</h3>
          <p className="text-xs text-slate-400">Granular call stats including conversion conversion probabilities per caller</p>

          <div className="mt-8 overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-4">Agent Name</th>
                  <th className="py-4 text-center">Calls Attempted</th>
                  <th className="py-4 text-center">Total Talk Time</th>
                  <th className="py-4 text-center">Avg Talk Time</th>
                  <th className="py-4 text-center">Interested Leads</th>
                  <th className="py-4 text-center">Converted Subscriptions</th>
                  <th className="py-4 text-center">Efficiency Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {stats.leaderboard.map((a, i) => {
                  const avgTalk = a.calls > 0 ? Math.round(a.talkTime / a.calls) : 0;
                  const efficiency = a.calls > 0 ? Math.min(Math.round(((a.converted + (a.interested * 0.3)) / a.calls) * 100), 100) : 0;
                  
                  return (
                    <tr key={i} className="hover:bg-slate-50/50 transition">
                      <td className="py-4 font-bold text-slate-700">{a.name}</td>
                      <td className="py-4 text-center font-semibold text-slate-700">{a.calls}</td>
                      <td className="py-4 text-center font-display">{Math.round(a.talkTime / 60)} mins</td>
                      <td className="py-4 text-center font-mono text-xs">{avgTalk}s</td>
                      <td className="py-4 text-center text-amber-600 font-bold">{a.interested}</td>
                      <td className="py-4 text-center text-emerald-600 font-bold">{a.converted}</td>
                      <td className="py-4 text-center font-semibold">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${efficiency >= 40 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : efficiency >= 20 ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 text-slate-600 border'}`}>
                          {efficiency}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };


  // ==========================================
  // FLOATING CALL DIALER INTERFACE
  // ==========================================
  const renderFloatingDialer = () => {
    if (!dialerState.isOpen) return null;

    const lead = dialerState.lead;
    const isConnecting = dialerState.status === 'dialing' || dialerState.status === 'ringing';
    const isLive = dialerState.status === 'connected';
    const isForm = dialerState.status === 'feedback';

    return (
      <div className="fixed bottom-6 right-6 w-96 bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl z-50 text-white flex flex-col justify-between animate-bounce-short">
        
        {/* Dialer Header */}
        <div className="flex justify-between items-center pb-4 border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isLive ? 'bg-emerald-500 live-pulse' : isConnecting ? 'bg-primary-500 calling-pulse animate-ping' : 'bg-amber-500 animate-pulse'}`}></span>
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">{dialerState.status} Outbound Channel</span>
          </div>
          {!isForm && (
            <button 
              onClick={() => {
                audioSynth.stop();
                setDialerState({ isOpen: false, lead: null, status: 'idle', duration: 0, notes: '', disposition: 'Interested', followUpDate: '' });
              }}
              className="text-slate-500 hover:text-slate-300"
            >
              <i data-lucide="x" className="w-5 h-5"></i>
            </button>
          )}
        </div>

        {/* Lead Identity Card */}
        <div className="py-6 text-center">
          <div className="w-16 h-16 rounded-full bg-primary-600 text-white flex items-center justify-center font-bold text-2xl mx-auto shadow-lg shadow-primary-500/10">
            {lead.name.charAt(0)}
          </div>
          <h4 className="font-bold text-lg mt-3 text-white">{lead.name}</h4>
          <span className="text-xs font-mono text-slate-400 block mt-1">{lead.phone}</span>
          <span className="text-[10px] text-slate-500 mt-0.5 block">{lead.city} | via {lead.source}</span>
        </div>

        {/* Dialing ringing connected view */}
        {!isForm ? (
          <div className="space-y-6">
            <div className="flex flex-col items-center justify-center bg-slate-950/80 border border-slate-800 p-4 rounded-2xl text-center">
              {isConnecting ? (
                <>
                  <div className="w-8 h-8 rounded-full border-2 border-primary-500 border-t-transparent animate-spin mb-3"></div>
                  <span className="text-xs text-slate-400 font-semibold animate-pulse uppercase tracking-widest">{dialerState.status === 'dialing' ? 'Dialing Trunk...' : 'Ringing Customer...'}</span>
                </>
              ) : (
                <>
                  <div className="text-3xl font-bold font-display text-emerald-400 tracking-wider">
                    00:{dialerState.duration.toString().padStart(2, '0')}
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 mt-2 block">Live Voice Recording active</span>
                </>
              )}
            </div>

            <button 
              onClick={handleHangUp}
              className="w-full py-4 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-2xl shadow-lg shadow-rose-600/20 transition flex items-center justify-center space-x-2 text-sm"
            >
              <i data-lucide="phone-off" className="w-4 h-4"></i>
              <span>Disconnect Call</span>
            </button>
          </div>
        ) : (
          /* Form disposition block */
          <form onSubmit={submitCallFeedback} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Call Disposition status</label>
              <select 
                value={dialerState.disposition}
                onChange={(e) => setDialerState({...dialerState, disposition: e.target.value})}
                className="mt-1 w-full p-3 bg-slate-950 border border-slate-800 rounded-xl outline-none text-xs"
              >
                <option value="Interested">Interested</option>
                <option value="Not Interested">Not Interested</option>
                <option value="Busy">Busy</option>
                <option value="Callback">Callback / Follow-up</option>
                <option value="Converted">Converted (SaaS Active)</option>
                <option value="Wrong Number">Wrong Number</option>
              </select>
            </div>

            {dialerState.disposition === 'Callback' && (
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Schedule Callback Date *</label>
                <input 
                  type="datetime-local" 
                  required
                  value={dialerState.followUpDate}
                  onChange={(e) => setDialerState({...dialerState, followUpDate: e.target.value})}
                  className="mt-1 w-full p-3 bg-slate-950 border border-slate-800 rounded-xl outline-none text-xs" 
                />
              </div>
            )}

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Call Discussion Notes *</label>
              <textarea 
                rows="2"
                required
                placeholder="Prospect discussion summary, custom deal size..."
                value={dialerState.notes}
                onChange={(e) => setDialerState({...dialerState, notes: e.target.value})}
                className="mt-1 w-full p-3 bg-slate-950 border border-slate-800 rounded-xl outline-none text-xs text-white"
              ></textarea>
            </div>

            <button 
              type="submit"
              className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-lg transition text-xs flex items-center justify-center space-x-1.5"
            >
              <i data-lucide="save" className="w-4 h-4"></i>
              <span>Save Call Details & Notes</span>
            </button>
          </form>
        )}

      </div>
    );
  };


  // Main Mount UI
  useEffect(() => {
    // Refresh lucide icons after any state change mount
    if (window.lucide) {
      window.lucide.createIcons();
    }
  });

  // Base navigation logic
  if (currentPage === 'landing') return renderLandingPage();
  if (currentPage === 'login') return renderLoginPage();

  const renderActiveView = () => {
    if (currentPage === 'dashboard') return renderDashboard();
    if (currentPage === 'leads') return renderLeads();
    if (currentPage === 'recordings') return renderRecordings();
    if (currentPage === 'analytics') return renderAnalytics();
    return renderDashboard();
  };

  return renderAppShell(
    <>
      {renderActiveView()}
      {renderFloatingDialer()}
    </>
  );
}

// React Mount
const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<CallFlowApp />);
