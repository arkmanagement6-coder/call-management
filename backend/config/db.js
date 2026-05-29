const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');

// Database storage paths
const DB_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DB_DIR, 'local_store.json');

// Memory store
let db = {
  users: [],
  leads: [],
  calls: [],
  teams: [],
  notifications: []
};

// Ensure data directory exists
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

// Save db to disk
function saveToDisk() {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving database to disk:', err);
  }
}

// Load db from disk
function loadFromDisk() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      db = JSON.parse(content);
      console.log('Local JSON Database loaded successfully.');
    } else {
      console.log('No local database file found. Generating seed data...');
      seedDatabase();
    }
  } catch (err) {
    console.error('Error loading database from disk. Resetting store.', err);
    seedDatabase();
  }
}

// Hash passwords synchronously for stable seeding
const hashPassword = (password) => {
  const salt = bcrypt.genSaltSync(10);
  return bcrypt.hashSync(password, salt);
};

// Seed database with premium mock data
function seedDatabase() {
  console.log('Seeding CRM Database...');
  
  // 1. Roles & Users
  const users = [
    {
      id: 'usr-sa1',
      name: 'Super Admin User',
      email: 'superadmin@callflow.com',
      password: hashPassword('admin123'),
      role: 'super-admin',
      phone: '+919999999999',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-a1',
      name: 'Admin Manager',
      email: 'admin@callflow.com',
      password: hashPassword('admin123'),
      role: 'admin',
      phone: '+918888888888',
      createdAt: new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-tl1',
      name: 'Vikram Singh (Team Lead)',
      email: 'tl@callflow.com',
      password: hashPassword('admin123'),
      role: 'team-leader',
      phone: '+917777777777',
      createdAt: new Date(Date.now() - 25 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-c1',
      name: 'Rahul Sharma',
      email: 'caller1@callflow.com',
      password: hashPassword('caller123'),
      role: 'candidate',
      phone: '+919876543210',
      targetCalls: 40,
      createdAt: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-c2',
      name: 'Priya Patel',
      email: 'caller2@callflow.com',
      password: hashPassword('caller123'),
      role: 'candidate',
      phone: '+919812345678',
      targetCalls: 40,
      createdAt: new Date(Date.now() - 20 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'usr-c3',
      name: 'Amit Verma',
      email: 'caller3@callflow.com',
      password: hashPassword('caller123'),
      role: 'candidate',
      phone: '+919898989898',
      targetCalls: 35,
      createdAt: new Date(Date.now() - 15 * 24 * 3600 * 1000).toISOString()
    }
  ];

  // 2. Teams
  const teams = [
    {
      id: 'team-1',
      name: 'Outbound Sales Titans',
      leaderId: 'usr-tl1',
      memberIds: ['usr-c1', 'usr-c2', 'usr-c3'],
      createdAt: new Date().toISOString()
    }
  ];

  // 3. Leads (variety of regions, sources, and conversion potentials)
  const leads = [
    { id: 'ld-101', name: 'Rajesh Kumar', phone: '+919988776655', email: 'rajesh.kumar@gmail.com', city: 'Delhi', source: 'Website Inquiry', status: 'Pending', assignedTo: 'usr-c1', createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-102', name: 'Kavita Iyer', phone: '+919123456701', email: 'kavita.iyer@yahoo.com', city: 'Mumbai', source: 'Google Ads', status: 'Interested', assignedTo: 'usr-c1', createdAt: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-103', name: 'Sandip Das', phone: '+919334455667', email: 'sandip.das@outlook.com', city: 'Kolkata', source: 'Facebook Lead Ad', status: 'Callback', assignedTo: 'usr-c1', followUpDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-104', name: 'Ayesha Khan', phone: '+919556677889', email: 'ayesha.khan@rediffmail.com', city: 'Hyderabad', source: 'Direct Reference', status: 'Converted', assignedTo: 'usr-c1', createdAt: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-105', name: 'Manish Singh', phone: '+919778899001', email: 'manish.singh@gmail.com', city: 'Bangalore', source: 'Website Inquiry', status: 'Not Interested', assignedTo: 'usr-c1', createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString() },
    
    { id: 'ld-106', name: 'Anjali Sharma', phone: '+919881234567', email: 'anjali.sharma@gmail.com', city: 'Pune', source: 'Google Ads', status: 'Pending', assignedTo: 'usr-c2', createdAt: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-107', name: 'Deepak Rao', phone: '+919223344556', email: 'deepak.rao@gmail.com', city: 'Chennai', source: 'Cold Outreach', status: 'Busy', assignedTo: 'usr-c2', createdAt: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-108', name: 'Sonia Gandhi', phone: '+919555444333', email: 'sonia.g@yahoo.com', city: 'Ahmedabad', source: 'Facebook Lead Ad', status: 'Interested', assignedTo: 'usr-c2', createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-109', name: 'Vijay Mallya', phone: '+919666777888', email: 'vijay.m@outlook.com', city: 'Goa', source: 'Website Inquiry', status: 'Wrong Number', assignedTo: 'usr-c2', createdAt: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-110', name: 'Pankaj Tripathi', phone: '+919777888999', email: 'pankaj.t@gmail.com', city: 'Lucknow', source: 'LinkedIn Lead', status: 'Callback', assignedTo: 'usr-c2', followUpDate: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(), createdAt: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString() },

    { id: 'ld-111', name: 'Tushar Kapoor', phone: '+919888999000', email: 'tushar.k@gmail.com', city: 'Jaipur', source: 'Google Ads', status: 'Pending', assignedTo: 'usr-c3', createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-112', name: 'Sushmita Sen', phone: '+919111222333', email: 'sush.sen@outlook.com', city: 'Indore', source: 'Website Inquiry', status: 'Interested', assignedTo: 'usr-c3', createdAt: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString() },
    { id: 'ld-113', name: 'Rohit Bal', phone: '+919333444555', email: 'rohit.bal@gmail.com', city: 'Delhi', source: 'Cold Outreach', status: 'Converted', assignedTo: 'usr-c3', createdAt: new Date(Date.now() - 12 * 24 * 3600 * 1000).toISOString() },
    
    // Unassigned Leads
    { id: 'ld-114', name: 'Meena Nair', phone: '+919444555666', email: 'meena.nair@gmail.com', city: 'Kochi', source: 'Website Inquiry', status: 'Pending', assignedTo: null, createdAt: new Date().toISOString() },
    { id: 'ld-115', name: 'Arjun Reddy', phone: '+919222444888', email: 'arjun.reddy@gmail.com', city: 'Hyderabad', source: 'Google Ads', status: 'Pending', assignedTo: null, createdAt: new Date().toISOString() },
    { id: 'ld-116', name: 'Simran Singh', phone: '+919555666777', email: 'simran.s@yahoo.com', city: 'Chandigarh', source: 'Facebook Lead Ad', status: 'Pending', assignedTo: null, createdAt: new Date().toISOString() },
    { id: 'ld-117', name: 'Kunal Kapoor', phone: '+919999888777', email: 'kunal.k@gmail.com', city: 'Bhopal', source: 'LinkedIn Lead', status: 'Pending', assignedTo: null, createdAt: new Date().toISOString() }
  ];

  // 4. Historical Calls
  const calls = [
    {
      id: 'cal-201',
      leadId: 'ld-104',
      agentId: 'usr-c1',
      agentName: 'Rahul Sharma',
      leadName: 'Ayesha Khan',
      duration: 185, // 3 mins 5 secs
      status: 'Converted',
      sentiment: 'Positive',
      summary: 'Customer was highly interested in our software product. Discussed SaaS plans and they immediately subscribed to the annual package.',
      notes: 'Payment verified, onboarding scheduled.',
      recordingUrl: '/audio/simulated_rec_1.mp3',
      timestamp: new Date(Date.now() - 10 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'cal-202',
      leadId: 'ld-105',
      agentId: 'usr-c1',
      agentName: 'Rahul Sharma',
      leadName: 'Manish Singh',
      duration: 42,
      status: 'Not Interested',
      sentiment: 'Negative',
      summary: 'Prospect stated they recently purchased a competing software and requested not to be called again.',
      notes: 'DND request registered.',
      recordingUrl: '/audio/simulated_rec_2.mp3',
      timestamp: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'cal-203',
      leadId: 'ld-102',
      agentId: 'usr-c1',
      agentName: 'Rahul Sharma',
      leadName: 'Kavita Iyer',
      duration: 120,
      status: 'Interested',
      sentiment: 'Positive',
      summary: 'Spoke about CallFlow CRM core components. Customer wants a live demo of the Team Leader and Live Monitoring options.',
      notes: 'Send demo calendar link via WhatsApp.',
      recordingUrl: '/audio/simulated_rec_3.mp3',
      timestamp: new Date(Date.now() - 12 * 3600 * 1000).toISOString()
    },
    {
      id: 'cal-204',
      leadId: 'ld-108',
      agentId: 'usr-c2',
      agentName: 'Priya Patel',
      leadName: 'Sonia Gandhi',
      duration: 95,
      status: 'Interested',
      sentiment: 'Neutral',
      summary: 'Briefed customer on CRM pricing packages. She asked to share the brochure PDF over email.',
      notes: 'Sent proposal PDF. Follow-up tomorrow.',
      recordingUrl: '/audio/simulated_rec_4.mp3',
      timestamp: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString()
    },
    {
      id: 'cal-205',
      leadId: 'ld-113',
      agentId: 'usr-c3',
      agentName: 'Amit Verma',
      leadName: 'Rohit Bal',
      duration: 210,
      status: 'Converted',
      sentiment: 'Positive',
      summary: 'Explained CRM custom analytics reports. Customer agreed to initiate a free 14-day trial and assigned 5 users.',
      notes: 'Super Admin and Admin accounts activated.',
      recordingUrl: '/audio/simulated_rec_5.mp3',
      timestamp: new Date(Date.now() - 12 * 24 * 3600 * 1000).toISOString()
    }
  ];

  // 5. Notifications
  const notifications = [
    {
      id: 'nt-1',
      userId: 'usr-tl1',
      title: 'New Lead Unassigned',
      message: 'A new high-priority lead Kunal Kapoor has registered from LinkedIn Leads.',
      read: false,
      timestamp: new Date(Date.now() - 3600 * 1000).toISOString()
    },
    {
      id: 'nt-2',
      userId: 'usr-c1',
      title: 'Upcoming Callback Reminder',
      message: 'You have an scheduled callback with Sandip Das at 11:30 AM.',
      read: false,
      timestamp: new Date(Date.now() - 2 * 3600 * 1000).toISOString()
    },
    {
      id: 'nt-3',
      userId: 'usr-a1',
      title: 'Conversion Achievement!',
      message: 'Rahul Sharma just closed a new Converted deal with Ayesha Khan.',
      read: true,
      timestamp: new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    }
  ];

  db.users = users;
  db.teams = teams;
  db.leads = leads;
  db.calls = calls;
  db.notifications = notifications;

  saveToDisk();
}

// Load database immediately
loadFromDisk();

// Database CRUD operations wrapping memory store
const dbManager = {
  // Generic operations
  getCollection: (name) => db[name] || [],
  
  find: (collection, queryFn) => {
    const list = db[collection] || [];
    return queryFn ? list.filter(queryFn) : list;
  },
  
  findOne: (collection, queryFn) => {
    const list = db[collection] || [];
    return list.find(queryFn);
  },
  
  insert: (collection, doc) => {
    if (!db[collection]) db[collection] = [];
    const newDoc = { id: uuidv4(), createdAt: new Date().toISOString(), ...doc };
    db[collection].push(newDoc);
    saveToDisk();
    return newDoc;
  },
  
  update: (collection, queryFn, updateData) => {
    const list = db[collection] || [];
    let updatedCount = 0;
    db[collection] = list.map(item => {
      if (queryFn(item)) {
        updatedCount++;
        return { ...item, ...updateData, updatedAt: new Date().toISOString() };
      }
      return item;
    });
    if (updatedCount > 0) saveToDisk();
    return updatedCount;
  },

  delete: (collection, queryFn) => {
    const originalLen = (db[collection] || []).length;
    db[collection] = (db[collection] || []).filter(item => !queryFn(item));
    const deletedCount = originalLen - db[collection].length;
    if (deletedCount > 0) saveToDisk();
    return deletedCount;
  },

  // Direct operations
  save: () => saveToDisk()
};

module.exports = dbManager;
