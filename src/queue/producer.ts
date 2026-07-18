import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.QUEUE_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });

export const notificationQueue = new Queue('notifications', { connection });

export const enqueueApplicationReceived = async (candidate_email: string, job_title: string) => {
  await notificationQueue.add('send_application_received_email', {
    candidate_email,
    job_title,
  }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
};

export const enqueueNewApplicantNotification = async (recruiter_email: string, job_title: string) => {
  await notificationQueue.add('send_new_applicant_email', {
    recruiter_email,
    job_title,
  }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
};

export const enqueueStageUpdate = async (candidate_email: string, new_stage: string, job_title: string) => {
  await notificationQueue.add('send_stage_update_email', {
    candidate_email,
    new_stage,
    job_title,
  }, { attempts: 3, backoff: { type: 'exponential', delay: 1000 } });
};
