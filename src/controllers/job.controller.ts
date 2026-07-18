import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { JobStatus } from '@prisma/client';

const createJobSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(10),
  status: z.enum(['open', 'closed']).default('open'),
});

export const createJob = async (req: Request, res: Response) => {
  try {
    const data = createJobSchema.parse(req.body);
    const userId = req.user!.id;
    const companyId = req.user!.company_id;

    if (!companyId) {
      return res.status(403).json({ error: 'User does not belong to a company' });
    }

    const job = await prisma.job.create({
      data: {
        title: data.title,
        description: data.description,
        status: data.status as JobStatus,
        company_id: companyId,
        created_by: userId,
      },
    });

    return res.status(201).json(job);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Create job error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const listJobs = async (req: Request, res: Response) => {
  try {
    const jobs = await prisma.job.findMany({
      where: { status: 'open' },
      include: {
        company: {
          select: { name: true },
        },
      },
    });

    return res.status(200).json(jobs);
  } catch (error) {
    console.error('List jobs error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getJob = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const job = await prisma.job.findUnique({
      where: { id },
      include: {
        company: { select: { name: true } },
      },
    });

    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }

    return res.status(200).json(job);
  } catch (error) {
    console.error('Get job error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateJobSchema = z.object({
  title: z.string().min(3).optional(),
  description: z.string().min(10).optional(),
  status: z.enum(['open', 'closed']).optional(),
});

export const updateJob = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data = updateJobSchema.parse(req.body);
    const companyId = req.user!.company_id;

    const existingJob = await prisma.job.findUnique({ where: { id } });

    if (!existingJob) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (existingJob.company_id !== companyId) {
      return res.status(403).json({ error: 'Forbidden: Cannot modify job from another company' });
    }

    const updatedJob = await prisma.job.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        status: data.status as JobStatus | undefined,
      },
    });

    return res.status(200).json(updatedJob);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: error.errors });
    }
    console.error('Update job error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteJob = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const companyId = req.user!.company_id;

    const existingJob = await prisma.job.findUnique({ where: { id } });

    if (!existingJob) {
      return res.status(404).json({ error: 'Job not found' });
    }

    if (existingJob.company_id !== companyId) {
      return res.status(403).json({ error: 'Forbidden: Cannot modify job from another company' });
    }

    await prisma.job.delete({ where: { id } });

    return res.status(204).send();
  } catch (error) {
    console.error('Delete job error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
