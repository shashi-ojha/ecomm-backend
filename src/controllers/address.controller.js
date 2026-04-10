import { User } from "../models/User.js";

export const getAddresses = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub).select("addresses");
    res.json(user.addresses || []);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch addresses" });
  }
};

export const addAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub);
    user.addresses.push(req.body);
    await user.save();
    res.json({ success: true, addresses: user.addresses });
  } catch (err) {
    res.status(500).json({ message: "Failed to add address" });
  }
};

export const deleteAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub);
    user.addresses = user.addresses.filter(a => a._id !== req.params.id);
    await user.save();
    res.json({ success: true, addresses: user.addresses });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete address" });
  }
};

export const setDefaultAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub);

    // remove default from all addresses
    user.addresses.forEach(a => (a.isDefault = false));

    const addr = user.addresses.id(req.params.id);
    if (!addr) return res.status(404).json({ message: "Address not found" });

    addr.isDefault = true;

    await user.save();

    res.json({ success: true, addresses: user.addresses });
  } catch (err) {
    res.status(500).json({ message: "Failed to set default address" });
  }
};

export const updateAddress = async (req, res) => {
  try {
    const user = await User.findById(req.user.sub);
    const addr = user.addresses.id(req.params.id);

    if (!addr) return res.status(404).json({ message: "Address not found" });

    Object.assign(addr, req.body);
    await user.save();

    res.json({ success: true, addresses: user.addresses });
  } catch (err) {
    res.status(500).json({ message: "Failed to update address" });
  }
};