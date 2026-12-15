const User = require("../models/User");
exports.getProfile = async (req, res) => {

    try {

        const user = await User.findById(req.user.id).select("name email role createdAt updatedAt");

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        res.json({
            success: true,
            user
        });

    } catch (error) {

        console.log(error);

        res.status(500).json({
            success: false,
            message: "Server Error"
        });

    }

};

exports.getUsers = async (_req, res) => {
    try {
        const users = await User.find().select("name email role createdAt").sort({ createdAt: -1 });
        res.json({ success: true, users });
    } catch (error) {
        console.error("User list error:", error);
        res.status(500).json({ success: false, message: "Unable to load users" });
    }
};