const rooms = new Map();

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);
    socket.on('stream:create', ({ roomId }, callback) => {
      if (rooms.has(roomId)) return callback({ error: 'Room exists' });
      rooms.set(roomId, { participants: [socket.id], ownerId: socket.id });
      socket.join(roomId);
      callback({ success: true });
      io.to(roomId).emit('stream:participants', { count: 1, ownerId: socket.id });
    });
    socket.on('stream:join', ({ roomId }, callback) => {
      const room = rooms.get(roomId);
      if (!room) return callback({ error: 'Room not found' });
      if (!room.participants.includes(socket.id)) room.participants.push(socket.id);
      socket.join(roomId);
      callback({ success: true });
      io.to(roomId).emit('stream:participants', { count: room.participants.length, ownerId: room.ownerId });
    });
    socket.on('stream:offer', ({ to, offer, roomId }) => io.to(to).emit('stream:offer', { from: socket.id, offer, roomId }));
    socket.on('stream:answer', ({ to, answer, roomId }) => io.to(to).emit('stream:answer', { from: socket.id, answer, roomId }));
    socket.on('stream:ice', ({ to, candidate, roomId }) => io.to(to).emit('stream:ice', { from: socket.id, candidate, roomId }));
    socket.on('stream:leave', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room) {
        room.participants = room.participants.filter(id => id !== socket.id);
        if (room.participants.length === 0) rooms.delete(roomId);
        else io.to(roomId).emit('stream:participants', { count: room.participants.length, ownerId: room.ownerId });
      }
      socket.leave(roomId);
    });
    socket.on('disconnect', () => {
      for (const [roomId, room] of rooms.entries()) {
        if (room.participants.includes(socket.id)) {
          room.participants = room.participants.filter(id => id !== socket.id);
          if (room.participants.length === 0) rooms.delete(roomId);
          else io.to(roomId).emit('stream:participants', { count: room.participants.length, ownerId: room.ownerId });
        }
      }
    });
  });
};