import cors from 'cors';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import { config } from './config.js';
import { createContainer } from './container.js';
import { createLocalAuthRouter } from './auth/localAuthRoutes.js';
import { socketAuthMiddleware } from './auth/middleware.js';
import { RoomManager } from './rooms/RoomManager.js';
import { listAvailableBotModels } from './bot/inferClient.js';

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: config.clientOrigin,
    methods: ['GET', 'POST'],
  },
  pingInterval: 15000,
  pingTimeout: 10000,
});

const container = createContainer();
const roomManager = new RoomManager(io, container.userRepo, container.matchRepo);

app.use(cors({ origin: config.clientOrigin }));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/bot/models', (_req, res) => {
  res.json({ models: listAvailableBotModels() });
});

app.use('/api/auth', createLocalAuthRouter(container.userRepo));

io.use(socketAuthMiddleware);

io.on('connection', (socket) => {
  const user = socket.data.user;
  console.log(`Socket connected: ${user.username} (${socket.id})`);
  roomManager.registerConnection(socket);
});

server.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
});