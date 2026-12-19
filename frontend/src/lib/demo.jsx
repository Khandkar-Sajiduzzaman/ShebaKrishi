import { createContext, useContext } from "react";

// True under /demo: screens show the sample data and never call the server.
const DemoContext = createContext(false);
export const useDemo = () => useContext(DemoContext);
export const DemoProvider = ({ children }) => <DemoContext.Provider value={true}>{children}</DemoContext.Provider>;
