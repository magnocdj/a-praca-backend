const http = require('http');
const { Server } = require('socket.io');

/**
 * BACKEND - A PRAÇA
 * Este código deve rodar no Render/Railway.
 */

const server = http.createServer((req, res) => {
  // Resposta simples para health check do Render
  res.writeHead(200);
  res.end('A Praca Backend is running...');
});

const io = new Server(server, {
  cors: {
    origin: "*", // Permite que seu site na Hostinger conecte aqui
    methods: ["GET", "POST"]
  }
});

const queue = []; // [{ socketId, intent }]
const activeRooms = new Map(); // roomId -> { users: [s1, s2] }

io.on('connection', (socket) => {
  console.log('Alguém chegou na praça:', socket.id);

  socket.on('join_queue', (data) => {
    const { intent } = data;
    
    const existingIdx = queue.findIndex(q => q.socketId === socket.id);
    if (existingIdx > -1) queue.splice(existingIdx, 1);

    const matchIndex = queue.findIndex(q => q.intent === intent && q.socketId !== socket.id);

    if (matchIndex > -1) {
      const peer = queue.splice(matchIndex, 1)[0];
      const peerSocket = io.sockets.sockets.get(peer.socketId);

      if (peerSocket) {
        const roomId = `room_${socket.id}_${peer.socketId}`;
        
        socket.join(roomId);
        peerSocket.join(roomId);
        
        activeRooms.set(roomId, { users: [socket.id, peer.socketId] });
        
        io.to(roomId).emit('match_found', { roomId });
        console.log(`[MATCH] Sala criada: ${roomId}`);
      } else {
        queue.push({ socketId: socket.id, intent });
      }
    } else {
      queue.push({ socketId: socket.id, intent });
      console.log(`[FILA] Usuário ${socket.id} esperando.`);
    }
  });

  socket.on('typing', (data) => {
    const room = Array.from(socket.rooms).find(r => r.startsWith('room_'));
    if (room) {
      socket.to(room).emit('peer_typing', { isTyping: data.isTyping });
    }
  });

  socket.on('send_message', (data) => {
    const room = Array.from(socket.rooms).find(r => r.startsWith('room_'));
    if (room) {
      socket.to(room).emit('receive_message', { text: data.text });
    }
  });

  socket.on('leave_room', () => {
    socket.disconnect();
  });

  socket.on('disconnecting', () => {
    const idx = queue.findIndex(q => q.socketId === socket.id);
    if (idx > -1) queue.splice(idx, 1);

    const room = Array.from(socket.rooms).find(r => r.startsWith('room_'));
    if (room) {
      socket.to(room).emit('peer_disconnected');
      activeRooms.delete(room);
    }
  });

  socket.on('disconnect', () => {
    console.log('Alguém saiu:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Backend A Praça ouvindo na porta ${PORT}`);
});
