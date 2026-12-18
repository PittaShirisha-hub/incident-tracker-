const router = require('express').Router();
const c = require('../controllers/incidentController');
const { authenticate, requireRole } = require('../middleware/auth');
const { validateId, validateIncident, validateStatus } = require('../middleware/validate');

router.use(authenticate);

// Fixed paths must be declared before '/:id'.
router.get('/stats', c.stats);
router.get('/trends', c.trends);
router.get('/export.csv', requireRole('admin'), c.exportCsv);
router.get('/', c.list);
router.post('/', validateIncident, c.create);
router.get('/:id', validateId, c.getOne);
router.put('/:id', validateId, validateIncident, c.update);
router.patch('/:id/status', validateId, validateStatus, c.updateStatus);
router.delete('/:id', validateId, requireRole('admin'), c.remove);

module.exports = router;
