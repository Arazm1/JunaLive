package com.junalive.demo.service;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;

import com.junalive.demo.dto.route.RouteStopDTO;

import tools.jackson.databind.JsonNode;

@Service 
public class TrainRouteBuilder {

    private static class Stop{
        String station, arrival, departure;
        boolean arrivalActual, departureActual;
    }


    public List<RouteStopDTO> build(JsonNode train, String station, int maxStops){
        List<Stop> stops = new ArrayList<>();


        for(JsonNode r : train.path("timeTableRows")){
            if(!r.path("commercialStop").asBoolean() || r.path("cancelled").asBoolean()){
                continue;
            }

            String code = r.path("stationShortCode").asText();
            boolean actual = r.hasNonNull("actualTime");
            String time = actual ? r.get("actualTime").asText()
                            : r.hasNonNull("liveEstimateTime") ? r.get("liveEstimateTime").asText()
                            : r.path("scheduledTime").asText();


            if("ARRIVAL".equals(r.path("type").asText())){
                Stop s = new Stop();
                s.station = code;
                s.arrival = time;
                s.arrivalActual = actual;
                stops.add(s);
            }
            else{
                Stop last = stops.isEmpty() ? null : stops.get(stops.size() - 1);
                
                if(last != null && last.station.equals(code) && last.departure == null){
                    last.departure = time;
                    last.departureActual = actual;
                }
                else{
                    Stop s = new Stop();
                    s.station = code;
                    s.departure = time;
                    s.departureActual = actual;
                    stops.add(s);
                }
            }
        }

        int end = -1;
        for(int i =  0; i < stops.size(); i++){
            if(stops.get(i).station.equals(station) && stops.get(1).arrival != null){
                end = 1;
                break;
            }
        }

        if(end < 0){
            return List.of();
        }


        List<Stop> part = stops.subList(Math.max(0, end + 1 - maxStops), end + 1);
        part.get(part.size() - 1).departure = null;
        
        
        return part.stream()
                        .map(s -> new RouteStopDTO(
                                        s.station, 
                                        s.arrival, 
                                        s.departure,
                                        s.arrivalActual,
                                        s.departureActual
                            )).toList();
    }
    
}
