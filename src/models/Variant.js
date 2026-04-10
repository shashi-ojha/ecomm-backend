import mongoose from "mongoose";

const variantSchema = new mongoose.Schema({
  name: { type: String, required: true },   
  values: [{ type: String }],              
});

export const Variant = mongoose.model("Variant", variantSchema);