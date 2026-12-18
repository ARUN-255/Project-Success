import { Route, Routes } from "react-router-dom";
import Splash from "./routes/Splash";
import College from "./routes/College";
import Login from "./routes/Login";
import Home from "./routes/Home";
import Track from "./routes/Track";
import Schedule from "./routes/Schedule";
import Profile from "./routes/Profile";
import NotFound from "./routes/NotFound";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Splash />} />
      <Route path="/college" element={<College />} />
      <Route path="/login" element={<Login />} />
      <Route path="/home" element={<Home />} />
      <Route path="/track" element={<Track />} />
      <Route path="/schedule" element={<Schedule />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
