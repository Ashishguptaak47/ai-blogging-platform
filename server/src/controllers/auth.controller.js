import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';
import { signToken } from '../middleware/auth.js';

// Express 5 forwards rejected promises from async handlers to the error
// handler automatically, so no try/catch or asyncHandler wrapper is needed.

export async function register(req, res) {
  const { name, email, password } = req.valid.body;

  const exists = await User.exists({ email });
  if (exists) throw ApiError.conflict('An account with this email already exists');

  const user = await User.create({ name, email, password }); // hashed in pre('save')
  res.status(201).json({ token: signToken(user), user });
}

export async function login(req, res) {
  const { email, password } = req.valid.body;

  // password has select:false, so ask for it explicitly
  const user = await User.findOne({ email }).select('+password');

  // Same message for "no user" and "wrong password" -> no account enumeration.
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  res.json({ token: signToken(user), user });
}

export async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw ApiError.unauthorized('User no longer exists');
  res.json({ user });
}
