import { Category } from "../models/Category.js";

export const addCategory = async (req, res) => {
  try {
    let { name, slug, parent, image } = req.body;

    if (!parent || parent === "") parent = null;

    const exists = await Category.findOne({ slug });
    if (exists) {
      return res.status(400).json({ message: "Category already exists" });
    }

    const category = await Category.create({
      name,
      slug,
      parent,
      image: image || ""
    });

    res.json({ success: true, category });

  } catch (err) {
    console.error("CATEGORY CREATE ERROR:", err);
    res.status(500).json({ message: err.message });
  }
};

export const getCategories = async (req, res) => {
  const categories = await Category.find();
  res.json({ success: true, categories });
};