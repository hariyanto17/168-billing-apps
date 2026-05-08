import { Request, Response, NextFunction } from "express";
import { getUserByUid, getAllUsers, updateUser, upsertUser, updateFcmToken } from "./services";
import { AppError } from "../../utils/errorHandler";

export const verifyUserController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { uid } = req.params as { uid: string };
    const user = await getUserByUid(uid);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.status(200).json({
      success: true,
      data: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: user.role,
        fcmToken: user.fcmToken,
        isActive: user.isActive,
      },
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to verify user"));
  }
};

export const getAllUsersController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const users = await getAllUsers();
    res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to fetch users"));
  }
};

export const updateUserController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { uid } = req.params as { uid: string };
    const user = await updateUser(uid, req.body);
    res.status(200).json({
      success: true,
      data: user,
      message: "User updated successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to update user"));
  }
};

/**
 * Upsert user - used for Firestore sync
 * If user doesn't exist, creates with provided data
 * If user exists, updates with provided data
 */
export const upsertUserController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { uid } = req.params as { uid: string };
    const user = await upsertUser(uid, req.body);
    res.status(200).json({
      success: true,
      data: user,
      message: "User synced successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to sync user"));
  }
};

/**
 * Update FCM token - used for cashierCafe app
 */
export const updateFcmTokenController = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { uid } = req.params as { uid: string };
    const { fcmToken } = req.body;

    if (!fcmToken) {
      return res.status(400).json({
        success: false,
        message: "fcmToken is required",
      });
    }

    const user = await updateFcmToken(uid, fcmToken);
    res.status(200).json({
      success: true,
      data: {
        id: user.id,
        uid: user.uid,
        fcmToken: user.fcmToken,
      },
      message: "FCM token updated successfully",
    });
  } catch (error) {
    next(new AppError("INTERNAL_SERVER_ERROR", "Failed to update FCM token"));
  }
};
