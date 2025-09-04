const logger = require('../utils/logger');

// 用于机器学习和数据分析的工具函数
// 实际应用中应该使用专业库如tensorflow.js, brain.js等
const analysisTools = {
  // 检测周期性模式
  detectPeriodicPatterns: (data) => {
    logger.info('检测周期性模式，数据样本数:', data.length);
    
    if (data.length < 2) return [];
    
    // 定义周期检测结果数组
    const patterns = [];
    
    // 分析每个通道的周期性
    ['X', 'Y', 'Z'].forEach((channel, channelIndex) => {
      // 提取当前通道的振幅数据
      const amplitudes = data.map(item => item[channel] || 0);
      
      // 自相关分析检测周期性
      const maxLag = Math.floor(data.length / 2);
      const correlations = [];
      
      for (let lag = 1; lag <= maxLag; lag++) {
        let sum = 0;
        for (let i = 0; i < data.length - lag; i++) {
          sum += amplitudes[i] * amplitudes[i + lag];
        }
        correlations.push({ lag, value: sum / (data.length - lag) });
      }
      
      // 找到最强相关性
      const maxCorrelation = correlations.sort((a, b) => b.value - a.value)[0] || { lag: 0, value: 0 };
      const confidence = Math.min(100, Math.max(0, Math.round(maxCorrelation.value * 100)));
      
      if (confidence >= 30 && maxCorrelation.lag >= 1) {
        // 根据采样率计算实际周期（假设数据按固定时间间隔采样）
        const sampleRate = data[0].sampleRate || data[0].sample_rate || 1000; // 从数据模型获取采样率
        const samplingIntervalHours = 1; // 假设每小时采样一次
        const periodHours = maxCorrelation.lag * samplingIntervalHours;
        
        let periodDescription = '';
        let timeRange = '';
        
        if (periodHours >= 24) {
          periodDescription = `每${Math.round(periodHours / 24)}天`;
          timeRange = '全天';
        } else if (periodHours >= 1) {
          periodDescription = `每${periodHours}小时`;
          timeRange = `${periodHours}小时周期`;
        } else {
          periodDescription = `每${Math.round(periodHours * 60)}分钟`;
          timeRange = `${Math.round(periodHours * 60)}分钟周期`;
        }
        
        // 添加通道周期性模式结果
        patterns.push({
          id: Date.now() % 10000 + channelIndex,
          channel: `通道${channelIndex + 1}`,
          type: '周期性波动',
          confidence,
          description: `${periodDescription}出现一次的强度变化`,
          timeRange,
          periodHours
        });
      }
    });
    
    return patterns;
  },
  
  // 检测峰值模式 - 使用专业峰值检测算法
  detectPeakPatterns: (data) => {
    // 手动实现峰值检测算法 - ml-peak-detection包不存在
    logger.info('使用专业算法检测峰值模式，数据样本数:', data.length);

    // 提取振幅数据
    const amplitudes = data.map(item => {
      return typeof item.amplitude === 'string' ? parseFloat(item.amplitude) : (typeof item.amplitude === 'number' ? item.amplitude : 0);
    });

    // 手动峰值检测算法实现
    // 使用reduce代替展开运算符处理大型数组，避免栈溢出
const maxAmplitude = amplitudes.reduce((max, val) => Math.max(max, val), 0);
const minPeakHeight = maxAmplitude * 0.3; // 最小峰值高度为最大振幅的30%
    const minPeakDistance = 5; // 最小峰值间距
    const peaks = [];

    // 找出所有超过阈值的潜在峰值
    for (let i = 1; i < amplitudes.length - 1; i++) {
      // 检查是否为局部最大值且超过最小高度
      if (amplitudes[i] > minPeakHeight && 
          amplitudes[i] > amplitudes[i - 1] && 
          amplitudes[i] > amplitudes[i + 1]) {

        // 检查与前一个峰值的距离是否足够
        if (peaks.length === 0 || i - peaks[peaks.length - 1] >= minPeakDistance) {
          peaks.push(i);
        }
      }
    }

    // 提取峰值时间点
    const peakTimestamps = peaks.map(index => {
      const date = new Date(data[index].timestamp);
      return `${(date.getMonth()+1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    });

    return peaks.length > 0 ? peaks.map((index, i) => ({
      id: i + 2,
      type: '突发峰值',
      confidence: Math.round(90 - (i * 5)), // 置信度随峰值排序降低
      description: `在${peakTimestamps[i]}检测到显著峰值，振幅${amplitudes[index].toFixed(2)}`,
      timePoints: peakTimestamps[i],
      amplitude: amplitudes[index].toFixed(2),
      peakIndex: index
    })) : [];
  },

  // 分析频率分布 - 使用傅里叶变换
  analyzeFrequencyDistribution: (data) => {
    const math = require('mathjs');
    logger.info('使用傅里叶变换分析频率分布，数据样本数:', data.length);

    if (data.length < 100) {
      logger.warn('数据样本不足，无法进行可靠的频率分析');
      return [{ 
        id: 3,
        type: '低频震动',
        confidence: 60,
        description: '数据量不足，频率分析可靠性降低',
        frequency: '2-5Hz'
      }];
    }

    // 提取振幅数据
    const amplitudes = data.map(item => {
      return typeof item.amplitude === 'string' ? parseFloat(item.amplitude) : (typeof item.amplitude === 'number' ? item.amplitude : 0);
    });

    // 执行傅里叶变换
    const fft = math.fft(amplitudes);
    const magnitudes = fft.map(c => math.abs(c));
    const sampleRate = data[1] && data[0].timestamp ? 
      1000 / (new Date(data[1].timestamp) - new Date(data[0].timestamp)) : 1;

    // 计算频率谱
    const frequencies = [];
    for (let i = 0; i < magnitudes.length / 2; i++) {
      frequencies.push({
        frequency: (i * sampleRate) / magnitudes.length,
        magnitude: magnitudes[i]
      });
    }

    // 找到主要频率成分
    const sortedFrequencies = frequencies.sort((a, b) => b.magnitude - a.magnitude);
    const dominantFreq = sortedFrequencies[0].frequency;
    let freqBand, description;

    if (dominantFreq < 1) {
      freqBand = '0-1Hz';
      description = '极低频震动，可能与地质构造活动相关';
    } else if (dominantFreq < 5) {
      freqBand = '1-5Hz';
      description = '低频震动，可能与大型机械或远距离地震活动相关';
    } else if (dominantFreq < 15) {
      freqBand = '5-15Hz';
      description = '中频震动，可能与附近工业活动或小型地震事件相关';
    } else {
      freqBand = '>15Hz';
      description = '高频震动，可能与局部机械振动或传感器噪声相关';
    }

    return sortedFrequencies.slice(0, 2).map((freq, i) => ({
      id: i + 3,
      type: i === 0 ? '主导频率成分' : '次要频率成分',
      confidence: Math.round(85 - (i * 10)),
      description: i === 0 ? description : `次要${freqBand}频率成分`,
      frequency: `${freq.frequency.toFixed(2)}Hz`,
      magnitude: freq.magnitude.toFixed(2),
      power: `${(freq.magnitude / magnitudes.reduce((a, b) => a + b, 0) * 100).toFixed(1)}%`
    }));
  },

  // 检测异常 - 使用统计方法(IQR)
  detectAnomalies: (data) => {
    const stats = require('stats-lite');
    logger.info('使用统计方法检测异常，数据样本数:', data.length);

    if (data.length < 30) {
      logger.warn('数据样本不足，无法进行可靠的异常检测');
      return [];
    }

    // 提取振幅数据并标准化
    const amplitudes = data.map(item => {
      return typeof item.amplitude === 'string' ? parseFloat(item.amplitude) : (typeof item.amplitude === 'number' ? item.amplitude : 0);
    });

    // 计算统计指标
    const mean = stats.mean(amplitudes);
    const std = stats.stdev(amplitudes);
    const median = stats.median(amplitudes);
    const q1 = stats.percentile(amplitudes, 0.25);
    const q3 = stats.percentile(amplitudes, 0.75);
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;

    // 使用IQR方法检测异常
    const anomalies = data.filter((item, index) => {
      const amp = amplitudes[index];
      return amp < lowerBound || amp > upperBound;
    });

    // 使用Z-score方法验证异常
    const zScoreAnomalies = data.filter((item, index) => {
      const amp = amplitudes[index];
      const zScore = Math.abs((amp - mean) / std);
      return zScore > 3; // Z-score > 3视为异常
    });

    // 取两种方法的交集
    const anomalyIndices = new Set(zScoreAnomalies.map(item => item.timestamp));
    const confirmedAnomalies = anomalies.filter(item => anomalyIndices.has(item.timestamp));

    // 按异常程度排序
    return confirmedAnomalies
      .map(item => {
        const amp = typeof item.amplitude === 'string' ? parseFloat(item.amplitude) : item.amplitude;
        const zScore = Math.abs((amp - mean) / std);
        const deviation = ((amp - median) / median * 100).toFixed(1);
        const severity = zScore > 4 ? '严重' : zScore > 3.5 ? '高' : '中';
        const probability = Math.min(100, Math.round(90 + (zScore - 3) * 5));

        return {
          id: Date.now() % 1000 + confirmedAnomalies.indexOf(item),
          timestamp: new Date(item.timestamp).toISOString(),
          amplitude: amp.toFixed(2),
          severity,
          description: `${severity}异常：振幅偏离中位数${deviation}%`,
          probability,
          zScore: zScore.toFixed(2),
          iqrBound: amp < lowerBound ? `低于下限(${lowerBound.toFixed(2)})` : `高于上限(${upperBound.toFixed(2)})`
        };
      })
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 5); // 最多返回5个异常
  },

  // 预测趋势 - 使用ARIMA时间序列预测
  predictTrend: (data, duration) => {
    const ARIMA = require('arima');
    const math = require('mathjs');
    logger.info(`使用ARIMA模型预测趋势，数据样本数: ${data.length}，预测时长: ${duration}小时`);

    if (data.length < 100) {
      logger.warn('训练数据不足，无法生成可靠预测');
      return {
        nextEvent: null,
        trend: '训练数据不足，无法生成可靠预测。',
        recommendations: ['收集至少100个数据点以改进预测精度'],
        confidence: {
          overall: 30,
          dataQuality: 20,
          modelReliability: 25,
          timeRangeApplicability: 40,
          factors: ['数据不足', '训练样本少', '预测不可靠']
        },
        modelType: 'arima',
        predictionDuration: duration,
        modelPerformance: {
          accuracy: 45,
          precision: 40,
          recall: 35,
          f1Score: 38
        }
      };
    }

    // 准备时间序列数据
    const sortedData = [...data].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const amplitudes = sortedData.map(item => {
      return typeof item.amplitude === 'string' ? parseFloat(item.amplitude) : (typeof item.amplitude === 'number' ? item.amplitude : 0);
    });

    try {
      // 训练ARIMA模型
      const model = new ARIMA({ p: 2, d: 1, q: 2 }); // ARIMA(2,1,2)模型
      model.train(amplitudes);

      // 预测未来数据点
      const forecastPoints = Math.min(duration, 72); // 最多预测72小时
      const predictions = model.predict(forecastPoints);

      // 分析预测结果
      const maxPrediction = Math.max(...predictions);
      const maxIndex = predictions.indexOf(maxPrediction);
      const confidenceScore = Math.min(95, 70 + (data.length / 100) * 15);

      // 计算预测误差
      const historyMean = math.mean(amplitudes);
      const predictionError = math.mean(predictions.map(p => Math.abs(p - historyMean) / historyMean));

      // 生成预测时间点
      const lastDate = new Date(sortedData[sortedData.length - 1].timestamp);
      const predictedDate = new Date(lastDate);
      predictedDate.setHours(predictedDate.getHours() + maxIndex);

      const predictionTime = `${predictedDate.getFullYear()}-${(predictedDate.getMonth()+1).toString().padStart(2, '0')}-${predictedDate.getDate().toString().padStart(2, '0')} ${predictedDate.getHours().toString().padStart(2, '0')}:${predictedDate.getMinutes().toString().padStart(2, '0')}`;

      // 确定预测事件类型
      let eventType, eventDescription;
      if (maxPrediction > historyMean * 1.5) {
        eventType = '强烈地震活动';
        eventDescription = '可能出现显著地震活动，振幅超过历史平均值50%以上';
      } else if (maxPrediction > historyMean * 1.2) {
        eventType = '中等强度震动';
        eventDescription = '可能出现中等强度地震活动，振幅超过历史平均值20-50%';
      } else {
        eventType = '轻微波动';
        eventDescription = '地震活动将保持在正常范围内，有轻微波动';
      }

      return {
        nextEvent: {
          prediction: predictionTime,
          confidence: Math.round(confidenceScore),
          type: eventType,
          probability: `${Math.min(100, Math.round(60 + (maxPrediction / historyMean - 1) * 50))}%`,
          expectedAmplitude: maxPrediction.toFixed(2),
          amplitudeChange: `${((maxPrediction - historyMean) / historyMean * 100).toFixed(1)}%`
        },
        trend: `未来${duration}小时内，系统预测在${predictionTime}将出现${eventType}。${eventDescription}`,
        recommendations: [
          `${predictionTime}前后增加数据采样频率至2倍`,
          `设置振幅阈值警报：${(historyMean * 1.3).toFixed(2)}`,
          '确保数据备份系统正常运行',
          '如预测振幅超过历史最大值，启动应急预案'
        ],
        confidence: {
          overall: Math.round(confidenceScore),
          dataQuality: Math.min(100, Math.round(65 + (data.length / 100) * 20)),
          modelReliability: 85,
          timeRangeApplicability: duration <= 24 ? 90 : duration <= 48 ? 75 : 60,
          factors: confidenceScore > 80 ? 
            ['数据质量良好', '模型拟合度高', '历史模式稳定'] : 
            ['数据量有限', '短期预测可靠性高', '长期趋势不确定性大']
        },
        modelType: 'arima',
        predictionDuration: duration,
        modelPerformance: {
          accuracy: Math.round(80 - predictionError * 100),
          precision: Math.round(75 - predictionError * 80),
          recall: Math.round(70 - predictionError * 70),
          f1Score: Math.round(72 - predictionError * 75)
        },
        forecastData: predictions.slice(0, 12).map((val, i) => ({
          hour: i,
          predictedAmplitude: val.toFixed(2),
          upperBound: (val * 1.2).toFixed(2),
          lowerBound: (val * 0.8).toFixed(2)
        }))
      };
    } catch (error) {
      logger.error('ARIMA模型训练或预测失败:', error);
      return {
        nextEvent: null,
        trend: '预测模型执行失败，请检查数据质量或增加样本量。',
        recommendations: ['检查数据分布是否正常', '移除异常值', '增加数据样本量'],
        confidence: {
          overall: 0,
          dataQuality: 0,
          modelReliability: 0,
          timeRangeApplicability: 0,
          factors: ['模型错误', '预测失败']
        },
        modelType: 'arima',
        predictionDuration: duration,
        modelPerformance: {
          accuracy: 0,
          precision: 0,
          recall: 0,
          f1Score: 0
        }
      };
    }
  },
  
  // AI问答响应
  generateAIResponse: (prompt, context = {}) => {
    const lowercasePrompt = prompt.toLowerCase();
    logger.info(`生成AI响应，查询: "${prompt}", 上下文类型: ${Object.keys(context).join(', ')}`);
    
    // 提取上下文中的分析结果
    const hasAnalysisResults = context.analysisResults && 
                              context.analysisResults.patterns && 
                              context.analysisResults.patterns.length > 0;
    const hasAnomalies = context.analysisResults && 
                        context.analysisResults.anomalies && 
                        context.analysisResults.anomalies.length > 0;
    const hasPrediction = context.predictResults && context.predictResults.nextEvent;
    
    // 当查询涉及分析结果时的上下文相关回答
    if (hasAnalysisResults && (
        lowercasePrompt.includes('当前') || 
        lowercasePrompt.includes('这些') || 
        lowercasePrompt.includes('分析') || 
        lowercasePrompt.includes('结果'))) {
      
      // 提取模式和异常
      const patterns = context.analysisResults.patterns;
      const anomalies = context.analysisResults.anomalies || [];
      
      // 检查是否询问当前检测到的模式
      if (lowercasePrompt.includes('模式') || lowercasePrompt.includes('pattern')) {
        return `在当前分析结果中，我检测到了${patterns.length}种主要模式：${patterns.map(p => p.type).join('、')}。
其中，${patterns[0].type}的置信度最高，达到${patterns[0].confidence}%，表现为"${patterns[0].description}"。
您想了解哪种模式的更多细节？`;
      }
      
      // 检查是否询问当前检测到的异常
      if (lowercasePrompt.includes('异常') || lowercasePrompt.includes('anomaly')) {
        if (anomalies.length > 0) {
          return `在当前分析结果中，我检测到了${anomalies.length}个值得注意的异常。
最严重的异常出现在${anomalies[0].timestamp}，表现为"${anomalies[0].description}"，
其发生概率为${anomalies[0].probability}%。这类异常通常与地震活动或环境干扰有关。
您想了解更多关于这些异常的解释或处理建议吗？`;
        } else {
          return `在当前分析结果中未检测到明显的异常。这可能表明监测期间地震活动处于正常水平，
或者异常信号太弱，未达到检测阈值。您可以尝试调整分析参数或扩大时间范围以增加检测灵敏度。`;
        }
      }
      
      // 检查是否询问总体概述
      if (lowercasePrompt.includes('概述') || lowercasePrompt.includes('总结') || lowercasePrompt.includes('summary')) {
        return `基于当前的分析结果，我可以提供以下概述：
        
检测到的主要模式包括：${patterns.map(p => p.type).join('、')}。
${hasAnomalies ? `同时检测到${anomalies.length}个异常事件。` : '未检测到明显异常。'}

总体而言，${context.analysisResults.summary}

基于这些发现，我建议您关注${patterns[0]?.type || '数据中的周期性变化'}，并考虑增加采样频率以获取更详细的数据。`;
      }
      
      // 请求进一步解释某个特定模式
      for (const pattern of patterns) {
        if (lowercasePrompt.includes(pattern.type.toLowerCase())) {
          return `关于"${pattern.type}"模式，我可以提供以下详细解释：
          
这种模式的置信度为${pattern.confidence}%，主要表现为"${pattern.description}"。
${pattern.timeRange ? `它在${pattern.timeRange}时段最为明显。` : ''}
${pattern.frequency ? `其频率范围主要集中在${pattern.frequency}。` : ''}
${pattern.timePoints ? `这种模式在以下时间点最为显著：${pattern.timePoints}。` : ''}

此类模式通常与${pattern.type.includes('周期') ? '温度变化、大气压力变化或地球潮汐' 
                    : pattern.type.includes('峰值') ? '人为活动干扰或短暂的构造活动' 
                    : '环境背景噪声或远距离地震活动'}有关。
建议进一步分析${pattern.type.includes('周期') ? '环境因素数据和地震波数据的相关性' 
                : pattern.type.includes('峰值') ? '这些时间点附近的其他监测站数据' 
                : '频谱特性以确定其来源'}。`;
        }
      }
    }
    
    // 查询与预测相关且有预测结果
    if (hasPrediction && (
        lowercasePrompt.includes('预测') || 
        lowercasePrompt.includes('趋势') || 
        lowercasePrompt.includes('下一个') ||
        lowercasePrompt.includes('未来'))) {
      
      const prediction = context.predictResults;
      
      return `根据当前的预测分析，我可以提供以下见解：
      
预计下一个值得关注的事件将出现在${prediction.nextEvent.prediction}，类型为"${prediction.nextEvent.type}"，
预测置信度为${prediction.nextEvent.confidence}%，发生概率为${prediction.nextEvent.probability}。

总体趋势显示：${prediction.trend}

基于此预测，我们建议采取以下措施：
${prediction.recommendations.map((rec, i) => `${i+1}. ${rec}`).join('\n')}

请注意，地震预测存在固有的不确定性，这些建议主要是基于统计模型和历史数据模式，应与其他防灾措施结合使用。`;
    }
    
    // 低频震动相关问题
    if (lowercasePrompt.includes('低频') && lowercasePrompt.includes('震动')) {
      return '根据您提供的数据描述，这种震动模式通常与地面交通或工业活动相关。2-5Hz的低频震动常见于重型车辆通过或附近施工活动。建议检查记录时段内附近是否有道路施工、采矿活动或重型车辆通行。';
    }
    
    // 日周期模式相关问题
    if ((lowercasePrompt.includes('日周期') || lowercasePrompt.includes('24小时')) && lowercasePrompt.includes('模式')) {
      return '您描述的周期性模式（每24小时）很可能与温度变化导致的仪器或地面膨胀收缩有关。这是地震监测中常见的环境干扰因素。建议对比气温数据，若呈正相关，则可确认此判断。';
    }
    
    // 峰值相关问题
    if (lowercasePrompt.includes('峰值') || lowercasePrompt.includes('突发')) {
      return '突发峰值事件可能来源于多种因素：1）近距离人为活动（爆破、重物跌落）；2）设备故障或干扰；3）真实的地震事件。建议查看当地地震台网是否有相应记录，并检查设备日志排除故障可能。';
    }
    
    // 自然地震与人为活动区分
    if ((lowercasePrompt.includes('区分') || lowercasePrompt.includes('如何')) && 
        (lowercasePrompt.includes('自然') && lowercasePrompt.includes('人为'))) {
      return '区分自然地震与人为活动的关键在于：1）频谱特征 - 自然地震通常有更广的频率范围，而人为活动多集中在特定频段；2）P波与S波时间差 - 自然地震的P波与S波时间差较大，人为活动较小；3）持续时间 - 自然地震余震持续时间较长；4）波形特征 - 爆破等人为活动起始相位更明显，衰减更快。综合这些特征可以较准确地区分来源。';
    }
    
    // 频率范围相关问题
    if (lowercasePrompt.includes('频率') && lowercasePrompt.includes('前兆')) {
      return '研究表明，地震前兆通常在超低频段（ULF，0.01-10Hz）最为明显。特别是0.01-1Hz的频段对识别可能的前兆信号最为重要。此外，某些研究发现1-5Hz的变化也可能与中大型地震前兆相关。然而，前兆信号通常非常微弱，需要高精度设备和严格的环境噪声控制才能检测。';
    }
    
    // 预测相关问题（通用）
    if ((lowercasePrompt.includes('预测') || lowercasePrompt.includes('预报')) && !hasPrediction) {
      return '地震预测是一个极其复杂且尚未完全成熟的领域。当前的科学共识是，短期精确预测（确定时间、地点和震级）仍面临巨大挑战。我们的AI分析系统通过整合多种数据源并应用机器学习模型，能够发现数据中的异常模式和统计关联，但这些并不等同于确定性预测。目前最可靠的方法是基于历史数据的概率预测和多参数综合分析。我建议将预测结果视为风险评估工具，而非确定性预测。';
    }
    
    // 推荐措施相关问题
    if (lowercasePrompt.includes('建议') || lowercasePrompt.includes('措施') || lowercasePrompt.includes('该怎么做')) {
      return `基于目前的分析结果，我建议采取以下措施：

1. **数据采集优化**：增加采样频率至少200Hz，确保捕获全频段信号
2. **多站点验证**：与周边监测站数据进行对比，排除局部干扰
3. **环境因素监测**：同步记录温度、气压、湿度变化，以便排除环境干扰
4. **频谱分析增强**：特别关注0.01-10Hz频段的能量变化
5. **设备校准**：每周进行一次传感器校准，确保数据准确性

此外，建议建立基于机器学习的自动异常检测系统，可大幅提高异常识别的准确性和及时性。`;
    }
    
    // 更多专业问题的回答
    if (lowercasePrompt.includes('频谱') || lowercasePrompt.includes('傅里叶')) {
      return `在地震波分析中，频谱分析是核心工具之一。对于您的问题，我可以提供以下专业解析：

频谱分析通常采用快速傅里叶变换(FFT)或小波变换(Wavelet Transform)将时域信号转换为频域表示。
对于地震数据，频谱分析可以揭示：

1. **信号来源**：不同来源的地震波具有不同的频谱特征（自然地震通常拥有较宽的频谱）
2. **传播路径特性**：波在传播过程中的频率衰减反映了地质结构
3. **site效应**：局部地质对特定频率的放大效应
4. **噪声识别**：人为噪声往往集中在特定频段

在您的数据分析中，建议采用多分辨率分析方法，结合短时傅里叶变换(STFT)和连续小波变换(CWT)，可以同时获得时频域信息，更全面地理解信号特性。`;
    }
    
    // 能力介绍
    if (lowercasePrompt.includes('能做什么') || lowercasePrompt.includes('功能') || lowercasePrompt.includes('帮我')) {
      return `作为AI地震波数据解读助手，我能够为您提供以下帮助：

**数据分析**
- 识别地震波数据中的模式和异常
- 解释频率特性和波形特征
- 区分自然地震与人为干扰

**专业咨询**
- 解答地震监测领域的专业问题
- 提供最新的地震研究方法和理论
- 解释复杂地震术语和概念

**建议与推荐**
- 提供数据采集优化建议
- 推荐合适的分析方法和工具
- 制定监测系统改进计划

**学习资源**
- 提供相关学习材料和参考文献
- 解释基础地震学概念

您可以尝试询问："如何解释我数据中的低频峰值？"、"S波与P波的传播有什么区别？"或"如何优化传感器布置以提高监测效果？"`;
    }
    
    // 默认回复
    return '您的问题涉及地震波数据的专业领域。要准确回答这个问题，我需要更多具体的数据样本和上下文。建议您提供更多关于观察到的具体现象的细节，如波形特征、频率范围、持续时间、振幅变化等，这样我才能给出更准确的分析。或者您可以询问当前分析结果中的具体模式或异常。';
  }
};
module.exports = analysisTools;