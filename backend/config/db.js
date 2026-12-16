const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("✅ MongoDB Connected Successfully");
  } catch (error) {
    console.log("❌ MongoDB Connection Error:", error.message);
    console.log("Check that MongoDB Atlas Network Access allows this machine's public IP and that MONGO_URI credentials are valid.");
    return false;
  }

  return true;
};

module.exports = connectDB;