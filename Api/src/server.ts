import { createServer } from 'node:http';
import { createApp } from './app.js';
import { environment } from './config/environment.js';
import AppDataSource from './database/data-source.js';
import { createMailService } from './modules/mail/mail.service.js';

await AppDataSource.initialize();

const app = createApp({
  dataSource: AppDataSource,
  environment,
  mailService: createMailService(environment),
});
const server = createServer(app);

server.listen(environment.API_PORT, environment.API_HOST, () => {
  console.log(
    `PostalService API listening at http://${environment.API_HOST}:${environment.API_PORT}`,
  );
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down`);
  server.close(async (error) => {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
