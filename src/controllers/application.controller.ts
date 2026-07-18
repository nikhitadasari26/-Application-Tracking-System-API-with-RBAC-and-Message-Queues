import { Request, Response } from 'express';
import { prisma } from '../db';
import { updateApplicationStageService } from '../services/stateMachine.service';
import { enqueueApplicationReceived, enqueueNewApplicantNotification } from '../queue/producer';

export const applyForJob = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const candidateId = req.user!.id;

    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: { creator: true }
    });

    if (!job || job.status !== 'open') {
      return res.status(404).json({ error: 'Job not found or not open' });
    }

    const candidate = await prisma.user.findUnique({ where: { id: candidateId } });

    // Use transaction to create Application and ApplicationHistory
    const application = await prisma.$transaction(async (tx) => {
      const app = await tx.application.create({
        data: {
          job_id: jobId,
          candidate_id: candidateId,
          stage: 'Applied',
        }
      });

      await tx.applicationHistory.create({
        data: {
          application_id: app.id,
          previous_stage: null,
          new_stage: 'Applied',
          changed_by: candidateId,
        }
      });

      return app;
    });

    // Enqueue notifications
    if (candidate) {
      await enqueueApplicationReceived(candidate.email, job.title);
    }
    await enqueueNewApplicantNotification(job.creator.email, job.title);

    return res.status(201).json(application);
  } catch (error) {
    console.error('Apply for job error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateApplicationStage = async (req: Request, res: Response) => {
  try {
    const { applicationId } = req.params;
    const { stage } = req.body;
    const userId = req.user!.id;
    const companyId = req.user!.company_id;

    if (!stage) {
      return res.status(400).json({ error: 'Stage is required' });
    }

    if (!companyId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const application = await updateApplicationStageService(
      applicationId,
      stage,
      userId,
      companyId
    );

    return res.status(200).json(application);
  } catch (error: any) {
    if (error.message.includes('Invalid stage transition') || error.message.includes('Application not found') || error.message.includes('Forbidden')) {
       // Return 400 Bad Request for invalid transition
       if (error.message.includes('Invalid stage transition')) {
           return res.status(400).json({ error: error.message });
       }
       if (error.message.includes('Forbidden')) {
           return res.status(403).json({ error: error.message });
       }
       return res.status(404).json({ error: error.message });
    }
    console.error('Update stage error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getApplication = async (req: Request, res: Response) => {
  try {
    const { applicationId } = req.params;
    const user = req.user!;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      include: {
        job: true,
        history: {
          orderBy: { changed_at: 'desc' }
        }
      }
    });

    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    if (user.role === 'candidate' && application.candidate_id !== user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if ((user.role === 'recruiter' || user.role === 'hiring_manager') && application.job.company_id !== user.company_id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    return res.status(200).json(application);
  } catch (error) {
    console.error('Get application error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const listJobApplications = async (req: Request, res: Response) => {
  try {
    const { jobId } = req.params;
    const { stage } = req.query;
    const companyId = req.user!.company_id;

    const job = await prisma.job.findUnique({ where: { id: jobId } });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (job.company_id !== companyId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const whereClause: any = { job_id: jobId };
    if (stage) {
      whereClause.stage = stage as string;
    }

    const applications = await prisma.application.findMany({
      where: whereClause,
      include: { candidate: { select: { email: true } } }
    });

    return res.status(200).json(applications);
  } catch (error) {
    console.error('List applications error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getMyApplications = async (req: Request, res: Response) => {
  try {
    const candidateId = req.user!.id;

    const applications = await prisma.application.findMany({
      where: { candidate_id: candidateId },
      include: {
        job: { select: { title: true, company: { select: { name: true } } } }
      }
    });

    return res.status(200).json(applications);
  } catch (error) {
    console.error('Get my applications error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
