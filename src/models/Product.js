import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema({
  rating: Number,
  comment: String,
  date: Date,
  reviewerName: String,
  reviewerEmail: String,
}, { _id: false });

const dimensionsSchema = new mongoose.Schema({
  width: Number,
  height: Number,
  depth: Number,
}, { _id: false });

const metaSchema = new mongoose.Schema({
  createdAt: Date,
  updatedAt: Date,
  barcode: String,
  qrCode: String,
}, { _id: false });

const productSchema = new mongoose.Schema({
  id: Number, // ✅ Client JSON uses id (not ObjectId)
  title: { type: String, required: true },
  description: String,
  category: String,
  price: Number,
  discountPercentage: Number,
  rating: Number,
  stock: Number,
  tags: [String],
  brand: String,
  sku: String,
  weight: Number,
  dimensions: dimensionsSchema,
  warrantyInformation: String,
  shippingInformation: String,
  availabilityStatus: String,
  reviews: [reviewSchema],
  returnPolicy: String,
  minimumOrderQuantity: Number,
  images: [String],
  thumbnail: String,
  meta: metaSchema
}, { timestamps: true });

export const Product = mongoose.model("Product", productSchema);