import { updateApplicationStageService } from '../src/services/stateMachine.service';
import { prisma } from '../src/db';
import { enqueueStageUpdate } from '../src/queue/producer';

jest.mock('../src/db', () => ({
  prisma: {
    application: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    applicationHistory: {
      create: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(prisma)),
  }
}));

jest.mock('../src/queue/producer', () => ({
  enqueueStageUpdate: jest.fn(),
}));

describe('State Machine Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should throw an error if application not found', async () => {
    (prisma.application.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(updateApplicationStageService('app1', 'Interview', 'user1', 'company1'))
      .rejects.toThrow('Application not found');
  });

  it('should throw an error if recruiter is from a different company', async () => {
    (prisma.application.findUnique as jest.Mock).mockResolvedValue({
      id: 'app1',
      stage: 'Applied',
      job: { company_id: 'company2' },
      candidate: { email: 'test@example.com' }
    });

    await expect(updateApplicationStageService('app1', 'Interview', 'user1', 'company1'))
      .rejects.toThrow('Forbidden: Cannot modify application for another company');
  });

  it('should throw an error for invalid stage transition', async () => {
    (prisma.application.findUnique as jest.Mock).mockResolvedValue({
      id: 'app1',
      stage: 'Applied',
      job: { company_id: 'company1' },
      candidate: { email: 'test@example.com' }
    });

    // Applied -> Offer is invalid
    await expect(updateApplicationStageService('app1', 'Offer', 'user1', 'company1'))
      .rejects.toThrow('Invalid stage transition from Applied to Offer');
  });

  it('should update stage and enqueue notification for valid transition', async () => {
    const mockApp = {
      id: 'app1',
      stage: 'Applied',
      job: { title: 'Software Engineer', company_id: 'company1' },
      candidate: { email: 'candidate@example.com' }
    };
    (prisma.application.findUnique as jest.Mock).mockResolvedValue(mockApp);
    (prisma.application.update as jest.Mock).mockResolvedValue({ ...mockApp, stage: 'Screening' });

    // Applied -> Screening is valid
    const result = await updateApplicationStageService('app1', 'Screening', 'user1', 'company1');

    expect(result.stage).toBe('Screening');
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.application.update).toHaveBeenCalledWith({
      where: { id: 'app1' },
      data: { stage: 'Screening' }
    });
    expect(prisma.applicationHistory.create).toHaveBeenCalledWith({
      data: {
        application_id: 'app1',
        previous_stage: 'Applied',
        new_stage: 'Screening',
        changed_by: 'user1',
      }
    });
    expect(enqueueStageUpdate).toHaveBeenCalledWith('candidate@example.com', 'Screening', 'Software Engineer');
  });
});
