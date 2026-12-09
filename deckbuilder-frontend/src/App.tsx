import { BrowserRouter } from "react-router-dom";
import { ButtonLabelLayer } from "./components/ButtonLabelLayer";
import { RouteStage } from "./layout/RouteStage";
import "./index.css";

export default function App() {
  return (
    <BrowserRouter>
      <RouteStage />
      <ButtonLabelLayer />
    </BrowserRouter>
  );
}