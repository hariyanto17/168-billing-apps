import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import { authenticate, requireAdmin } from "../../middleware/authMiddleware";
import {
    createSuggestionController,
    getAllSuggestionsController,
    getSuggestionByIdController,
    updateSuggestionController,
    deleteSuggestionController,
} from "./controller";
import { validateCreateSuggestion, validateUpdateSuggestion } from "./validation";

const router = Router();

// Public route - anyone can submit suggestions
router.post("/", validateCreateSuggestion, catchAsync(createSuggestionController));

// Protected routes - require authentication
router.get("/", catchAsync(getAllSuggestionsController));
router.get("/:id", catchAsync(getSuggestionByIdController));

// Admin only routes
router.patch("/:id", requireAdmin, validateUpdateSuggestion, catchAsync(updateSuggestionController));
router.delete("/:id", requireAdmin, catchAsync(deleteSuggestionController));

export default router;
