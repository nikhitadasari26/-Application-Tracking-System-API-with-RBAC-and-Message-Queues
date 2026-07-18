import { Router } from 'express';
import { updateApplicationStage, getApplication, getMyApplications } from '../controllers/application.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requireRole } from '../middlewares/rbac.middleware';

const router = Router();

// Candidate get their own applications
router.get('/me', authenticate, requireRole(['candidate']), getMyApplications);

// Get application by id
router.get('/:applicationId', authenticate, getApplication);

// Recruiter update stage
router.put('/:applicationId/stage', authenticate, requireRole(['recruiter', 'hiring_manager']), updateApplicationStage);

export default router;
