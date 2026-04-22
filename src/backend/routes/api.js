const express = require('express');
const router = express.Router();
const routeController = require('../controllers/routeController');
const pointController = require('../controllers/pointController');
const auth = require('../middleware/auth');

router.use(auth);

router.get('/routes', routeController.getRoutes);
router.post('/routes', routeController.createRoute);
router.get('/routes/:id', routeController.getRouteById);
router.put('/routes/:id', routeController.updateRoute);
router.delete('/routes/:id', routeController.deleteRoute);
router.get('/routes/:id/geojson', routeController.getRouteGeoJSON);

router.get('/routes/:routeId/points', pointController.getPointsByRoute);
router.post('/routes/:routeId/points', pointController.addPoint);
router.patch('/routes/:routeId/points/reorder', pointController.reorderPoints);
router.put('/points/:pointId', pointController.updatePoint);
router.delete('/points/:pointId', pointController.deletePoint);

module.exports = router;