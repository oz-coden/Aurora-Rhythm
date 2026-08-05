using UnityEngine;

namespace AuroraRhythm.Game
{
    public class LaneVisualizer : MonoBehaviour
    {
        [Header("Settings")]
        public float TargetHitY = 0f;
        public float LaneWidth = 1.5f;
        public int NumberOfLanes = 8; // 0 to 7 visually (Aurora Left, 1-6, Aurora Right)
        
        [Header("Appearance")]
        public Color LineColor = new Color(1f, 1f, 1f, 0.3f);
        public float LineThickness = 0.05f;
        public Color JudgementLineColor = new Color(1f, 0.2f, 0.4f, 0.8f);
        public float JudgementLineThickness = 0.1f;

        [Header("Length")]
        public float VisualLength = 50f; // How far up the lanes extend

        private void Start()
        {
            DrawLanes();
            DrawJudgementLine();
        }

        private void DrawLanes()
        {
            // Center is between lane 3 and 4 (index 3.5)
            float centerOffset = 3.5f;

            // We need 9 lines to border 8 lanes (from index 0 to 8)
            for (int i = 0; i <= NumberOfLanes; i++)
            {
                // Calculate X position for the border
                // Left edge of lane i is at (i - 0.5)
                // Left edge of lane 0 is at -0.5. 
                // X = ((i - 0.5) - centerOffset) * LaneWidth
                float borderX = ((i - 0.5f) - centerOffset) * LaneWidth;

                GameObject lineObj = new GameObject($"LaneLine_{i}");
                lineObj.transform.SetParent(transform);
                
                LineRenderer lr = lineObj.AddComponent<LineRenderer>();
                lr.material = new Material(Shader.Find("Sprites/Default"));
                lr.startColor = LineColor;
                lr.endColor = new Color(LineColor.r, LineColor.g, LineColor.b, 0f); // Fade out at the top
                lr.startWidth = LineThickness;
                lr.endWidth = LineThickness;
                lr.positionCount = 2;
                lr.useWorldSpace = false;
                
                lr.SetPosition(0, new Vector3(borderX, TargetHitY - 2f, 0f)); // Slight extension below judgement line
                lr.SetPosition(1, new Vector3(borderX, TargetHitY + VisualLength, 0f));
            }
        }

        private void DrawJudgementLine()
        {
            float centerOffset = 3.5f;
            float startX = (-0.5f - centerOffset) * LaneWidth; // Left edge of lane 0
            float endX = ((NumberOfLanes - 0.5f) - centerOffset) * LaneWidth; // Right edge of lane 7

            GameObject lineObj = new GameObject("JudgementLine");
            lineObj.transform.SetParent(transform);
            
            LineRenderer lr = lineObj.AddComponent<LineRenderer>();
            lr.material = new Material(Shader.Find("Sprites/Default"));
            lr.startColor = JudgementLineColor;
            lr.endColor = JudgementLineColor;
            lr.startWidth = JudgementLineThickness;
            lr.endWidth = JudgementLineThickness;
            lr.positionCount = 2;
            lr.useWorldSpace = false;
            
            lr.SetPosition(0, new Vector3(startX, TargetHitY, 0f));
            lr.SetPosition(1, new Vector3(endX, TargetHitY, 0f));
        }
    }
}
