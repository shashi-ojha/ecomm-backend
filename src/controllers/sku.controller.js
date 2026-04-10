import { SKU } from "../models/SKU.js";
import { Product } from "../models/Product.js";

export const getSkus = async (req, res) => {
  try {
    const skus = await SKU.find().populate("product").sort({ createdAt: -1 });
    res.json({ success: true, skus });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const addSku = async (req, res) => {
  try {
    const sku = await SKU.create(req.body);

    // ✅ Connect SKU to product
    await Product.findByIdAndUpdate(req.body.product, {
      $push: { variants: sku._id }
    });

    res.json({ success: true, sku });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const updateSku = async (req, res) => {
  try {
    const sku = await SKU.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    res.json({ success: true, sku });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const deleteSku = async (req, res) => {
  try {
    const sku = await SKU.findById(req.params.id);

    if (!sku) return res.status(404).json({ message: "SKU not found" });

    await Product.findByIdAndUpdate(sku.product, {
      $pull: { variants: sku._id }
    });

    await SKU.findByIdAndDelete(req.params.id);

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};


// ✅ Generate combinations recursively
function generateCombinations(arr) {
  return arr.reduce(
    (acc, curr) => acc.flatMap(a => curr.map(b => [...a, b])),
    [[]]
  );
}

// ✅ The API: Generate SKUs
export const generateSkuCombinations = async (req, res) => {
  try {
    const { productId, selectedVariants } = req.body;

    if (!productId) {
      return res.status(400).json({ message: "productId is required" });
    }

    if (!selectedVariants || Object.keys(selectedVariants).length === 0) {
      return res.status(400).json({ message: "No variants selected" });
    }

    // ✅ Step 1: Extract arrays of values
    const arrays = Object.values(selectedVariants).filter(arr => arr.length > 0);

    if (arrays.length === 0) {
      return res.status(400).json({ message: "At least one variant value required" });
    }

    // ✅ Step 2: Generate combinations
    const combos = generateCombinations(arrays);

    const createdSKUs = [];

    for (const combo of combos) {

      const attributes = [];
      let i = 0;

      for (const vName of Object.keys(selectedVariants)) {
        if (selectedVariants[vName].length > 0) {
          attributes.push({
            variant: vName,
            value: combo[i]
          });
          i++;
        }
      }

      // ✅ Prevent duplicate SKU for same combination
      const exists = await SKU.findOne({
        product: productId,
        "attributes.variant": attributes[0].variant,
        "attributes.value": attributes[0].value
      });

      if (exists) continue;

      // ✅ Create new SKU
      const sku = await SKU.create({
        product: productId,
        attributes,
        price: 0,
        mrp: 0,
        stock: 0,
        image: "",
        skuCode: `SKU-${Date.now()}-${Math.floor(Math.random()*999)}`
      });

      // ✅ Attach SKU to Product
      await Product.findByIdAndUpdate(productId, {
        $push: { variants: sku._id }
      });

      createdSKUs.push(sku);
    }

    res.json({
      success: true,
      total: createdSKUs.length,
      skus: createdSKUs
    });

  } catch (err) {
    console.error("SKU GENERATION ERROR:", err);
    res.status(500).json({ message: err.message });
  }
};
