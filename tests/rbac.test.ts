import { requireRole } from '../src/middlewares/rbac.middleware';
import { Request, Response, NextFunction } from 'express';

describe('RBAC Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction;

  beforeEach(() => {
    mockRequest = {};
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    nextFunction = jest.fn();
  });

  it('should return 401 if user is not authenticated (no role)', () => {
    mockRequest.user = undefined;
    const middleware = requireRole(['recruiter']);
    
    middleware(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Unauthorized: User role not found' });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should return 403 if user does not have the required role', () => {
    mockRequest.user = { id: '1', role: 'candidate', company_id: null };
    const middleware = requireRole(['recruiter']);
    
    middleware(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(mockResponse.status).toHaveBeenCalledWith(403);
    expect(mockResponse.json).toHaveBeenCalledWith({ error: 'Forbidden: Insufficient permissions' });
    expect(nextFunction).not.toHaveBeenCalled();
  });

  it('should call next if user has the required role', () => {
    mockRequest.user = { id: '2', role: 'recruiter', company_id: 'company1' };
    const middleware = requireRole(['recruiter']);
    
    middleware(mockRequest as Request, mockResponse as Response, nextFunction);

    expect(nextFunction).toHaveBeenCalled();
  });
});
