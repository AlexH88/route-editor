const prisma = require('../prisma/client');

// Helper: перенумерация точек после удаления/вставки
const renumberOrders = async (routeId) => {
  const points = await prisma.point.findMany({
    where: { routeId },
    orderBy: { order: 'asc' }
  });
  for (let i = 0; i < points.length; i++) {
    if (points[i].order !== i) {
      await prisma.point.update({
        where: { id: points[i].id },
        data: { order: i }
      });
    }
  }
};

// GET /api/routes/:routeId/points
exports.getPointsByRoute = async (req, res, next) => {
  try {
    const { routeId } = req.params;
    const points = await prisma.point.findMany({
      where: { routeId: Number(routeId) },
      orderBy: { order: 'asc' }
    });
    res.json(points);
  } catch (error) { next(error); }
};

// POST /api/routes/:routeId/points
exports.addPoint = async (req, res, next) => {
  try {
    const { routeId } = req.params;
    let { latitude, longitude, order } = req.body;
    if (latitude === undefined || longitude === undefined) {
      return res.status(400).json({ error: 'latitude and longitude required' });
    }
    const route = await prisma.route.findUnique({ where: { id: Number(routeId) } });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    // Проверка прав: пользователь может добавлять точки только в свои маршруты
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const lastPoint = await prisma.point.findFirst({
      where: { routeId: Number(routeId) },
      orderBy: { order: 'desc' }
    });
    const maxOrder = lastPoint ? lastPoint.order : -1;
    if (order === undefined || order > maxOrder + 1) order = maxOrder + 1;
    if (order < 0) order = 0;
    const point = await prisma.$transaction(async (tx) => {
      await tx.point.updateMany({
        where: { routeId: Number(routeId), order: { gte: order } },
        data: { order: { increment: 1 } }
      });
      return await tx.point.create({
        data: { latitude, longitude, order, routeId: Number(routeId) }
      });
    });
    res.status(201).json(point);
  } catch (error) { next(error); }
};

// PUT /api/points/:pointId
exports.updatePoint = async (req, res, next) => {
  try {
    const { pointId } = req.params;
    const { latitude, longitude, order } = req.body;
    const existingPoint = await prisma.point.findUnique({
      where: { id: Number(pointId) },
      include: { route: true }
    });
    if (!existingPoint) return res.status(404).json({ error: 'Point not found' });
    const route = existingPoint.route;
    // Проверка прав
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (order !== undefined && order !== existingPoint.order) {
      await prisma.$transaction(async (tx) => {
        // временно убираем точку
        await tx.point.update({
          where: { id: Number(pointId) },
          data: { order: -1 }
        });
        // сдвигаем точки после удаления
        await tx.point.updateMany({
          where: { routeId: route.id, order: { gt: existingPoint.order } },
          data: { order: { decrement: 1 } }
        });
        // сдвигаем точки для вставки на новое место
        await tx.point.updateMany({
          where: { routeId: route.id, order: { gte: order } },
          data: { order: { increment: 1 } }
        });
        // обновляем точку
        await tx.point.update({
          where: { id: Number(pointId) },
          data: {
            latitude: latitude !== undefined ? latitude : existingPoint.latitude,
            longitude: longitude !== undefined ? longitude : existingPoint.longitude,
            order
          }
        });
      });
    } else {
      await prisma.point.update({
        where: { id: Number(pointId) },
        data: {
          latitude: latitude !== undefined ? latitude : existingPoint.latitude,
          longitude: longitude !== undefined ? longitude : existingPoint.longitude
        }
      });
    }
    const updated = await prisma.point.findUnique({ where: { id: Number(pointId) } });
    res.json(updated);
  } catch (error) { next(error); }
};

// DELETE /api/points/:pointId
exports.deletePoint = async (req, res, next) => {
  try {
    const { pointId } = req.params;
    const point = await prisma.point.findUnique({
      where: { id: Number(pointId) },
      include: { route: true }
    });
    if (!point) return res.status(404).json({ error: 'Point not found' });
    const route = point.route;
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const deletedOrder = point.order;
    await prisma.$transaction(async (tx) => {
      await tx.point.delete({ where: { id: Number(pointId) } });
      await tx.point.updateMany({
        where: { routeId: route.id, order: { gt: deletedOrder } },
        data: { order: { decrement: 1 } }
      });
    });
    res.status(204).send();
  } catch (error) { next(error); }
};

// PATCH /api/routes/:routeId/points/reorder
exports.reorderPoints = async (req, res, next) => {
  try {
    const { routeId } = req.params;
    const { pointIds } = req.body;
    if (!Array.isArray(pointIds)) {
      return res.status(400).json({ error: 'pointIds must be an array' });
    }
    const route = await prisma.route.findUnique({ where: { id: Number(routeId) } });
    if (!route) return res.status(404).json({ error: 'Route not found' });
    if (req.user.role.name !== 'ADMIN' && route.userId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const points = await prisma.point.findMany({ where: { routeId: Number(routeId) }, select: { id: true } });
    const existingIds = points.map(p => p.id);
    const allExist = pointIds.every(id => existingIds.includes(Number(id)));
    if (!allExist || pointIds.length !== existingIds.length) {
      return res.status(400).json({ error: 'Invalid pointIds: all points of the route must be provided' });
    }
    await prisma.$transaction(
      pointIds.map((id, idx) =>
        prisma.point.update({ where: { id: Number(id) }, data: { order: idx } })
      )
    );
    res.json({ message: 'Points reordered successfully' });
  } catch (error) { next(error); }
};