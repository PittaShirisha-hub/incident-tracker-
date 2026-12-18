const router = require('express').Router();
const c = require('../controllers/userController');
const { authenticate, requireRole } = require('../middleware/auth');
const { validateId, validateRole } = require('../middleware/validate');

router.use(authenticate, requireRole('admin'));
router.get('/', c.list);
router.patch('/:id/role', validateId, validateRole, c.setRole);

module.exports = router;
