const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'callflow_crm_super_secure_jwt_token_secret_key_2026';

// General Authenticated JWT session checker
const authenticateJWT = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (authHeader) {
    const token = authHeader.split(' ')[1]; // Bearer <token>

    jwt.verify(token, JWT_SECRET, (err, user) => {
      if (err) {
        return res.status(403).json({ success: false, message: 'Invalid or expired token session.' });
      }

      req.user = user;
      next();
    });
  } else {
    res.status(401).json({ success: false, message: 'Authorization header is missing.' });
  }
};

// Check for specific role clearance
const restrictToRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'User not authenticated.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: `Access denied. Role [${req.user.role}] lacks authorized privileges for this operation.` 
      });
    }

    next();
  };
};

module.exports = {
  authenticateJWT,
  restrictToRoles
};
