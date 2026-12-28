import { createServer } from 'node:http';
import { createApp } from './app.js';
import { environment } from './config/environment.js';
import AppDataSource from './database/data-source.js';
import { ContractorAssignmentService } from './modules/contractors/assignment.service.js';
import { createMailService } from './modules/mail/mail.service.js';

await AppDataSource.initialize();

const mailService = createMailService(environment);
const app = createApp({
  dataSource: AppDataSource,
  environment,
  mailService,
});
const server = createServer(app);
const assignments = new ContractorAssignmentService(AppDataSource, mailService);
let arrivalCheck: Promise<void> | undefined;
const arrivalTimer = setInterval(() => {
  if (arrivalCheck) return;
  arrivalCheck = assignments
    .checkForArrivals()
    .catch((error: unknown) =>
      console.error('Failed to check postal arrivals', error),
    )
    .finally(() => {
      arrivalCheck = undefined;
    });
}, 60_000);

server.listen(environment.API_PORT, environment.API_HOST, () => {
  console.log(
    `PostalService API listening at http://${environment.API_HOST}:${environment.API_PORT}`,
  );
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}; shutting down`);
  clearInterval(arrivalTimer);
  server.close(async (error) => {
    await arrivalCheck;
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
