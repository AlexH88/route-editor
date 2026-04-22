const prisma = require('../prisma/client');
const bcrypt = require('bcryptjs');

exports.getAllUsers = async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: { select: { name: true } },
        createdAt: true,
        updatedAt: true
      }
    });
    res.json(users);
  } catch (error) { next(error); }
};

exports.getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await prisma.user.findUnique({
      where: { id: Number(id) },
      select: {
        id: true,
        email: true,
        name: true,
        role: { select: { name: true } },
        createdAt: true,
        updatedAt: true
      }
    });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (error) { next(error); }
};

exports.createUser = async (req, res, next) => {
  try {
    const { email, password, name, roleName } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'User already exists' });
    const role = await prisma.role.findUnique({ where: { name: roleName || 'USER' } });
    if (!role) return res.status(400).json({ error: 'Invalid role name' });
    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { email, password: hashed, name, roleId: role.id },
      select: { id: true, email: true, name: true, role: { select: { name: true } } }
    });
    res.status(201).json(user);
  } catch (error) { next(error); }
};

exports.updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { email, name, password, roleName } = req.body;
    const updateData = {};
    if (email !== undefined) updateData.email = email;
    if (name !== undefined) updateData.name = name;
    if (password) updateData.password = await bcrypt.hash(password, 10);
    if (roleName) {
      const role = await prisma.role.findUnique({ where: { name: roleName } });
      if (!role) return res.status(400).json({ error: 'Invalid role name' });
      updateData.roleId = role.id;
    }
    const user = await prisma.user.update({
      where: { id: Number(id) },
      data: updateData,
      select: { id: true, email: true, name: true, role: { select: { name: true } } }
    });
    res.json(user);
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'User not found' });
    }
    next(error);
  }
};

exports.deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    await prisma.user.delete({ where: { id: Number(id) } });
    res.status(204).send();
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'User not found' });
    }
    next(error);
  }
};