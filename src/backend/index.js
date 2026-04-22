require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const http = require('http');
const { Server } = require('socket.io');
const { createClient } = require('redis');
const { createAdapter } = require('@socket.io/redis-adapter');

const authRouter = require('./routes/auth');
const usersRouter = require('./routes/users');
const apiRouter = require('./routes/api');
const errorHandler = require('./middleware/errorHandler');
const limiter = require('./middleware/rateLimit');
const streamSocket = require('./socket/stream');

const app = express();
const server = http.createServer(app);

// Middleware
app.use(helmet());
app.use(compression());
app.use(cors({ origin: process.env.CORS_ORIGIN }));
app.use(express.json({ limit: '10mb' }));
app.use(limiter);
app.use(express.static('public'));

// Routes
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api', apiRouter);
app.get('/health', (req, res) => res.json({ status: 'ok' }));
app.use(errorHandler);

// Socket.IO с Redis адаптером для масштабирования
const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();
Promise.all([pubClient.connect(), subClient.connect()]).then(() => {
  const io = new Server(server, {
    cors: { origin: process.env.CORS_ORIGIN },
    adapter: createAdapter(pubClient, subClient),
  });
  streamSocket(io);
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));