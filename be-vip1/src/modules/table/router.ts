import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  getAllTablesController,
  getTableController,
  createTableController,
  updateTableController,
  deleteTableController,
  upsertTableController,
  getTableBySwitchAndTypeController,
} from "./controller";

const router = Router();

router.get("/", catchAsync(getAllTablesController));
router.get("/by-switch", catchAsync(getTableBySwitchAndTypeController)); // For migration
router.get("/:id", catchAsync(getTableController));
router.post("/", catchAsync(upsertTableController)); // Uses upsert for Firestore sync
router.patch("/:id", catchAsync(updateTableController));
router.delete("/:id", catchAsync(deleteTableController));

export default router;
