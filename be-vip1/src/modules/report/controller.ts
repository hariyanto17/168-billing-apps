import { Request, Response } from "express";
import { sendDailyReport } from "./services";

export const sendDailyReportHandler = async (req: Request, res: Response) => {
    await sendDailyReport();
    res.status(200).json({ success: true, message: "Daily report triggered" });
};
