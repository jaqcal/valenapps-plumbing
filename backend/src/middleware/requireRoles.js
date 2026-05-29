function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user?.role)) {
      return res.status(403).json({ error: 'Role access required' });
    }

    next();
  };
}

module.exports = requireRoles;
