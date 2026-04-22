const prisma = require('../prisma/client');
const redisClient = require('../utils/redis');

exports.getRoutes = async (req, res, next) => {
  try {
    const where = req.user.role.name === 'ADMIN' ? {} : { userId: req.user.id };
    const routes = await prisma.route.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { points: { orderBy: { order: 'asc' } } }
    });
    res.json(routes);
  } catch (error) { next(error); }
};

exports.createRoute = async (req, res, next) => {
  try {
    const { name, description } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'Name required' });
    const route = await prisma.route.create({
      data: { name, description, userId: req.user.id }
    });
    res.status(201).json(route);
  } catch (error) { next(error); }
};

exports.getRouteById = async (req, res, next) => {
  try {
    const route = await prisma.route.findUnique({
      where: { id: Number(req.params.id) },
      include: { points: { orderBy: { order: 'asc' } } }
    });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(route);
  } catch (error) { next(error); }
};

exports.updateRoute = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    const route = await prisma.route.findUnique({ where: { id: Number(id) } });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const updated = await prisma.route.update({
      where: { id: Number(id) },
      data: { name, description }
    });
    await redisClient.del(`geojson:${id}`);
    res.json(updated);
  } catch (error) { next(error); }
};

exports.deleteRoute = async (req, res, next) => {
  try {
    const { id } = req.params;
    const route = await prisma.route.findUnique({ where: { id: Number(id) } });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await prisma.route.delete({ where: { id: Number(id) } });
    await redisClient.del(`geojson:${id}`);
    res.status(204).send();
  } catch (error) { next(error); }
};

exports.getRouteGeoJSON = async (req, res, next) => {
  try {
    const { id } = req.params;
    const cacheKey = `geojson:${id}`;
    const cached = await redisClient.get(cacheKey);
    if (cached) return res.json(JSON.parse(cached));
    const route = await prisma.route.findUnique({
      where: { id: Number(id) },
      include: { points: { orderBy: { order: 'asc' } } }
    });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    const features = [];
    if (route.points.length > 1) {
      features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: route.points.map(p => [p.longitude, p.latitude]) },
        properties: { name: route.name, type: 'route' }
      });
    }
    route.points.forEach(p => {
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.longitude, p.latitude] },
        properties: { order: p.order, id: p.id, type: 'waypoint' }
      });
    });
    const geoJSON = { type: 'FeatureCollection', features };
    await redisClient.setEx(cacheKey, 600, JSON.stringify(geoJSON));
    res.json(geoJSON);
  } catch (error) { next(error); }
};