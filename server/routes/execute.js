import express from "express";
const router = express.Router();

router.post("/", (req, res) => {
  res.json({ message: "Execute API working!" });
});

export default router;
