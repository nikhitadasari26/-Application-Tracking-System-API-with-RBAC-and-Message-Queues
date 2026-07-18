import { Router } from 'express';
import { createJob, listJobs, getJob, updateJob, deleteJob } from '../controllers/job.controller';
import { applyForJob, listJobApplications } from '../controllers/application.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRole } from '../middlewares/rbac.middleware';

const router = Router();

// Public/Authenticated open listing
router.get('/', listJobs);
router.get('/:id', getJob);

// Protected recruiter operations
router.post('/', authenticate, requireRole(['recruiter']), createJob);
router.put('/:id', authenticate, requireRole(['recruiter']), updateJob);
router.delete('/:id', authenticate, requireRole(['recruiter']), deleteJob);

// Candidate apply
router.post('/:jobId/applications', authenticate, requireRole(['candidate']), applyForJob);

// Recruiter/Hiring manager listing applications for a job
router.get('/:jobId/applications', authenticate, requireRole(['recruiter', 'hiring_manager']), listJobApplications);

export default router;
