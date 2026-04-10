import { Product } from "../models/Product.js";

// export const getProducts = async (req, res) => {
//   try {
//     const products = await Product.find({});
//     res.json({ success: true, products });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// };


export const getProducts = async (req, res) => {
  try {
    // Query params
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;

    const search = req.query.search || "";
    const category = req.query.category || "";
    const brand = req.query.brand || "";

    // sort=price:asc or title:desc
    const sortParam = req.query.sort || "createdAt:desc";
    const [sortField, sortOrder] = sortParam.split(":");
    const sortQuery = { [sortField]: sortOrder === "asc" ? 1 : -1 };

    const filter = {};

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { brand: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } }
      ];
    }

    if (category) filter.category = category;
    if (brand) filter.brand = brand;

    const total = await Product.countDocuments(filter);

    const products = await Product.find(filter)
      .sort(sortQuery)
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      success: true,
      products,
      total,
      page,
      totalPages: Math.ceil(total / limit),
      limit,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

export const getProductById = async (req, res) => {
  try {
    // const product = await Product.findOne({ id: req.params.id });
    const product = await Product.findOne({ _id: req.params.id });
    if (!product)
      return res.status(404).json({ success: false, message: "Product not found" });

    res.json({ success: true, product });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const createProduct = async (req, res) => {
  try {
    const product = await Product.create(req.body);
    res.json({ success: true, product });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const updateProduct = async (req, res) => {
  try {
    const product = await Product.findOneAndUpdate(
      { id: req.params.id },
      req.body,
      { new: true }
    );

    res.json({ success: true, product });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

export const deleteProduct = async (req, res) => {
  try {
    await Product.deleteOne({ id: req.params.id });
    res.json({ success: true, message: "Product deleted" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};