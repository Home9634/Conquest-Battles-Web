For Raspberry PI deployment

git pull
npm run build:server
(first time) cd server | pm2 start dist/index.js --name conquest-battles-server
pm2 restart conquest-battles-server