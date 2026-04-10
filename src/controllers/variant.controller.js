import { Variant } from "../models/Variant.js";

export const getVariants = async (req, res) => {
  try {
    const variants = await Variant.find().sort({ createdAt: -1 });
    res.json({ success: true, variants });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addVariant = async (req, res) => {
  try {
    const { name, values } = req.body;

    const exists = await Variant.findOne({ name });
    if (exists) return res.status(400).json({ message: "Variant already exists" });

    const variant = await Variant.create({ name, values });
    res.json({ success: true, variant });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const updateVariant = async (req, res) => {
  try {
    const variant = await Variant.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json({ success: true, variant });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const deleteVariant = async (req, res) => {
  try {
    await Variant.findByIdAndDelete(req.params.id);
    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};