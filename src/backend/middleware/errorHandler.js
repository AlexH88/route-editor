const logger = require('../utils/logger');

module.exports = (err, req, res, next) => {
  logger.error(err.stack);
  if (err.code === 'P2002') return res.status(409).json({ error: 'Duplicate entry' });
  if (err.code === 'P2025') return res.status(404).json({ error: 'Record not found' });
  res.status(500).json({ error: 'Internal server error' });
};