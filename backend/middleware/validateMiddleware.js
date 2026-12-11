const { validationResult } = require('express-validator');

/**
 * Checks express-validator results and returns a 400 response
 * with clear field error details when validation fails.
 */
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array()[0].msg,
            errors: errors.array().map((err) => ({
                field: err.path,
                message: err.msg,
            })),
        });
    }

    next();
};

module.exports = { handleValidationErrors };
