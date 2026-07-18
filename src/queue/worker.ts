import { Worker, Job } from 'bullmq';
import IORedis from 'ioredis';
import fs from 'fs';
import path from 'path';

const connection = new IORedis(process.env.QUEUE_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });
const LOG_FILE = path.join(__dirname, '../../mock_emails.log');

const appendLog = (logEntry: any) => {
  fs.appendFileSync(LOG_FILE, JSON.stringify(logEntry) + '\n');
};

const processJob = async (job: Job) => {
  const timestamp = new Date().toISOString();
  
  if (job.name === 'send_application_received_email') {
    appendLog({
      timestamp,
      to: job.data.candidate_email,
      subject: `Application Received: ${job.data.job_title}`,
      body: 'Thank you for applying...'
    });
  } else if (job.name === 'send_new_applicant_email') {
    appendLog({
      timestamp,
      to: job.data.recruiter_email,
      subject: `New Applicant: ${job.data.job_title}`,
      body: 'A candidate has applied to your job.'
    });
  } else if (job.name === 'send_stage_update_email') {
    appendLog({
      timestamp,
      to: job.data.candidate_email,
      subject: `Stage Updated: ${job.data.job_title}`,
      body: `Your application stage is now ${job.data.new_stage}`
    });
  }
};

const worker = new Worker('notifications', processJob, { connection });

worker.on('completed', job => {
  console.log(`${job.id} has completed!`);
});

worker.on('failed', (job, err) => {
  console.log(`${job?.id} has failed with ${err.message}`);
});

console.log('Worker is listening for jobs...');
