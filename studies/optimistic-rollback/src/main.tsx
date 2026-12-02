import { mountStudy } from "@lightui/study-kit";
import { StageView } from "./StageView";
import { StudyView } from "./StudyView";
import "./styles.css";

mountStudy("optimistic-rollback", StudyView, StageView);
