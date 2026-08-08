import { createApp } from './app.js';
import { createStore } from './db.js';

const port = Number(process.env.PORT ?? 3001);
const store = createStore(process.env.DB_FILE ?? 'data/pyramid.db');
const app = createApp(store);

app.listen(port, () => {
  console.log(`[pyramid] API à l'écoute sur http://localhost:${port}`);
});
