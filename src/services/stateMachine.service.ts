import { prisma } from '../db';
import { enqueueStageUpdate } from '../queue/producer';

const VALID_TRANSITIONS: Record<string, string[]> = {
  'Applied': ['Screening', 'Rejected'],
  'Screening': ['Interview', 'Rejected'],
  'Interview': ['Offer', 'Rejected'],
  'Offer': ['Hired', 'Rejected'],
  'Hired': [],
  'Rejected': []
};

export const updateApplicationStageService = async (
  applicationId: string,
  newStage: string,
  userId: string,
  companyId: string
) => {
  const application = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      job: true,
      candidate: true,
    }
  });

  if (!application) {
    throw new Error('Application not found');
  }

  if (application.job.company_id !== companyId) {
    throw new Error('Forbidden: Cannot modify application for another company');
  }

  const currentStage = application.stage;

  if (currentStage === newStage) {
    return application; // No change
  }

  const allowedNextStages = VALID_TRANSITIONS[currentStage] || [];
  
  if (!allowedNextStages.includes(newStage)) {
    throw new Error(`Invalid stage transition from ${currentStage} to ${newStage}`);
  }

  // Use a transaction to guarantee data consistency
  const updatedApplication = await prisma.$transaction(async (tx) => {
    const updatedApp = await tx.application.update({
      where: { id: applicationId },
      data: { stage: newStage },
    });

    await tx.applicationHistory.create({
      data: {
        application_id: applicationId,
        previous_stage: currentStage,
        new_stage: newStage,
        changed_by: userId,
      }
    });

    return updatedApp;
  });

  // Background job to send notification
  await enqueueStageUpdate(application.candidate.email, newStage, application.job.title);

  return updatedApplication;
};
