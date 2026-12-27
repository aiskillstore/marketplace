---
name: finals-study-guide
description: 按学校和课程匹配长安大学、西安交通大学、西安电子科技大学的 9 个期末复习导读，帮助学生确定复习范围、定位对应的原创练习、安排错题复测。适用于问本校某门课先练什么、A/B 卷怎么选或如何核对复习范围。
---

# 按校选课与复测

先从学生的话中提取学校、课程和想练的知识点。可以把“西交大”识别为西安交通大学，“西电”识别为西安电子科技大学，“高数”“线代”分别对应高等数学和线性代数。“交大”“长大”可能指多所学校，无法确认时只追问必要信息。

- 匹配学校和课程后，给出适合当前目标的复习建议、一道对应的自测题入口和一个检查动作。题号对应仓库的 `practice.md`，导读页也有同一道自编题和解析。想先独立练习的学生只需题目和提示。
- 只给出知识点时，可按知识点推荐并标明题目归属。指定的学校、课程版本或章节不在下方清单中时，说明覆盖范围，避免用其他学校或不同学期的资料替代。若用户已有候选卷，可按其给出的范围、题图和卷别比较。
- 复习时间有限时，优先核对本学期教学范围，再挑一题闭卷试做。根据首个错误换一道同类题复测。时间允许时，可留一套同范围的卷子隔天再做。

## 9 个课程入口

### 长安大学

1. [**线性代数** · 行变换与行列式](https://by.baoyanyun.com/finals/s/chd/%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0/?utm_source=github&utm_campaign=course_guide_01)
   用一道小矩阵题练习消元。每次行变换后记录行列式是否改变，最后用直接展开复核。

2. [**工程热力学** · 卡诺循环与热效率](https://by.baoyanyun.com/finals/s/chd/%E5%B7%A5%E7%A8%8B%E7%83%AD%E5%8A%9B%E5%AD%A6/?utm_source=github&utm_campaign=course_guide_01)
   画出热机和两个热源之间的能量流向。计算效率前，先确认温度都已换算为开尔文。

3. [**高等数学** · 三角形区域上的二重积分](https://by.baoyanyun.com/finals/s/chd/%E9%AB%98%E7%AD%89%E6%95%B0%E5%AD%A6/?utm_source=github&utm_campaign=course_guide_01)
   先画出三角形的三条边，再分别用水平线和竖直线扫过区域。检查交换积分次序后覆盖的区域是否相同。

### 西安交通大学

4. [**高等数学** · 指数函数的极限](https://by.baoyanyun.com/finals/s/xjtu/%E9%AB%98%E7%AD%89%E6%95%B0%E5%AD%A6/?utm_source=github&utm_campaign=course_guide_01)
   先判断分母的阶数，再决定分子需要展开到哪一项。对照解析检查首个没有被抵消的项。

5. [**线性代数** · 含参数方程组的解](https://by.baoyanyun.com/finals/s/xjtu/%E7%BA%BF%E6%80%A7%E4%BB%A3%E6%95%B0/?utm_source=github&utm_campaign=course_guide_01)
   消元到含参数的系数时停下来，把系数等于零的情况单独代回。改变右端常数，检查解的个数如何变化。

6. [**大学物理** · 斜面运动与能量守恒](https://by.baoyanyun.com/finals/s/xjtu/%E5%A4%A7%E5%AD%A6%E7%89%A9%E7%90%86/?utm_source=github&utm_campaign=course_guide_01)
   画出斜面和初末位置，标出高度差。先用能量法求末速度，再用沿斜面方向的加速度验算。

### 西安电子科技大学

7. [**Python 语言** · 列表引用与切片](https://by.baoyanyun.com/finals/s/xdu/Python%E8%AF%AD%E8%A8%80/?utm_source=github&utm_campaign=course_guide_01)
   为每个列表对象画一个框，变量用箭头指向框。区分修改已有列表和把变量重新指向一个列表，再运行程序核对。

8. [**通信原理** · 符号速率与比特率](https://by.baoyanyun.com/finals/s/xdu/%E9%80%9A%E4%BF%A1%E5%8E%9F%E7%90%86/?utm_source=github&utm_campaign=course_guide_01)
   把每符号比特数、符号速率和比特率分栏写下。将调制阶数改为原来的两倍，重新判断每个符号携带的信息量。

9. [**信号与系统** · 离散线性卷积](https://by.baoyanyun.com/finals/s/xdu/%E4%BF%A1%E5%8F%B7%E4%B8%8E%E7%B3%BB%E7%BB%9F/?utm_source=github&utm_campaign=course_guide_01)
   标出两序列的起点和终点，手算卷积，再用输出长度和各项之和复核。

课程目录于 2026 年 12 月 26 日核对。题目由本站团队编写，考试范围以任课教师通知为准。导读链接带 GitHub 来源和活动标记。课程导读可直接阅读。查看站内自测和解析、勾选复习任务需要登录。仓库里的原创练习可直接阅读。离线时可按题号查阅仓库里的 `practice.md`。
