import { io, Socket } from 'socket.io-client';
import { API_URL } from './api.js';

export function createSocket(token: string): Socket {
  return io(API_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: false,
  });
}