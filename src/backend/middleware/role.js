module.exports = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (allowedRoles.includes(req.user.role.name)) return next();
    res.status(403).json({ error: 'Forbidden' });
  };
};