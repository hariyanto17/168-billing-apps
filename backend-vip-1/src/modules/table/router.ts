import { Router } from "express";
import { catchAsync } from "../../utils/catchAsyc";
import {
  getAllTablesController,
  getTableController,
  createTableController,
  updateTableController,
  deleteTableController,
} from "./controller";

const router = Router();

router.get("/", catchAsync(getAllTablesController));
router.get("/:id", catchAsync(getTableController));
router.post("/", catchAsync(createTableController));
router.patch("/:id", catchAsync(updateTableController));
router.delete("/:id", catchAsync(deleteTableController));

export default router;
