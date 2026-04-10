import mongoose from "mongoose";

const skuSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },

  attributes: [
    {
      variant: { type: String },   // Color
      value: { type: String }      // Red
    }
  ],

  price: { type: Number, required: true },
  mrp: { type: Number, required: true },
  stock: { type: Number, required: true },

  image: { type: String },
  skuCode: { type: String, unique: true },

  createdAt: { type: Date, default: Date.now }
});

export const SKU = mongoose.model("SKU", skuSchema);